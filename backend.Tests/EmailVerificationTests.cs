using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Microsoft.Extensions.Logging.Abstractions;
using WatsStore.Api.Infrastructure.Email;
using Xunit;

namespace WatsStore.Tests;

/// <summary>Captures verification codes instead of delivering them.</summary>
public sealed class CapturingVerificationNotifier : IEmailVerificationNotifier
{
    public List<(string Email, string Code, string Link)> Sent { get; } = new();

    public Task SendVerificationCodeAsync(string toEmail, string toName, string code, string verifyLink, CancellationToken cancellationToken = default)
    {
        Sent.Add((toEmail, code, verifyLink));
        return Task.CompletedTask;
    }
}

public sealed class VerificationFactory : CommerceFactory
{
    public CapturingVerificationNotifier Notifier { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.ConfigureServices(services =>
        {
            services.RemoveAll<IEmailVerificationNotifier>();
            services.AddSingleton<IEmailVerificationNotifier>(Notifier);
        });
    }
}

public class EmailVerificationTests
{
    private static object RegisterPayload(string email) => new
    {
        ownerName = "Test Merchant",
        email,
        password = "<redacted>",
        storeName = "متجر الاختبار",
        whatsAppNumber = "01012345678",
        businessCategory = "ملابس وأزياء",
        city = "القاهرة"
    };

    private static async Task<(HttpClient Client, string Token)> RegisterMerchant(VerificationFactory app, string email)
    {
        // CommerceFactory creates the SQLite schema lazily via Seed().
        await app.Seed();
        var client = app.CreateClient();
        var res = await client.PostAsJsonAsync("/api/auth/register", RegisterPayload(email));
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var body = await res.Content.ReadFromJsonAsync<JsonElement>();
        Assert.False(body.GetProperty("emailVerified").GetBoolean());
        return (client, body.GetProperty("token").GetString()!);
    }

    [Fact]
    public async Task Register_creates_unverified_store_and_sends_six_digit_code()
    {
        await using var app = new VerificationFactory();
        var email = $"verify-{Guid.NewGuid():N}@test.invalid";
        await RegisterMerchant(app, email);

        Assert.Single(app.Notifier.Sent);
        var sent = app.Notifier.Sent[0];
        Assert.Equal(email, sent.Email);
        Assert.Matches(@"^\d{6}$", sent.Code);
        Assert.Contains("code=" + sent.Code, sent.Link);

        await app.WithDb(async db =>
        {
            var store = await db.Stores.FirstAsync(s => s.Email == email);
            Assert.Null(store.EmailVerifiedAt);
            Assert.False(store.IsEmailVerified);
            Assert.NotNull(store.EmailVerificationCodeHash);
            // Only the hash is stored — never the raw code.
            Assert.NotEqual(sent.Code, store.EmailVerificationCodeHash);
            Assert.True(store.EmailVerificationCodeExpiresAt > DateTime.UtcNow);
        });
    }

    [Fact]
    public async Task Verify_rejects_wrong_code_then_accepts_correct_code_once()
    {
        await using var app = new VerificationFactory();
        var email = $"verify-{Guid.NewGuid():N}@test.invalid";
        var (client, _) = await RegisterMerchant(app, email);
        var code = app.Notifier.Sent.Single().Code;
        var wrong = code == "000000" ? "111111" : "000000";

        var bad = await client.PostAsJsonAsync("/api/auth/verify-email", new { email, code = wrong });
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);

        var ok = await client.PostAsJsonAsync("/api/auth/verify-email", new { email, code });
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);

        await app.WithDb(async db =>
        {
            var store = await db.Stores.FirstAsync(s => s.Email == email);
            Assert.True(store.IsEmailVerified);
            // Single-use: hash is cleared on success.
            Assert.Null(store.EmailVerificationCodeHash);
        });
    }

    [Fact]
    public async Task Verify_rejects_expired_code()
    {
        await using var app = new VerificationFactory();
        var email = $"verify-{Guid.NewGuid():N}@test.invalid";
        var (client, _) = await RegisterMerchant(app, email);
        var code = app.Notifier.Sent.Single().Code;

        await app.WithDb(async db =>
        {
            var store = await db.Stores.FirstAsync(s => s.Email == email);
            store.EmailVerificationCodeExpiresAt = DateTime.UtcNow.AddMinutes(-1);
            await db.SaveChangesAsync();
        });

        var res = await client.PostAsJsonAsync("/api/auth/verify-email", new { email, code });
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
    }

    [Fact]
    public async Task Resend_never_enumerates_and_cooldown_protects_then_new_code_replaces_old()
    {
        await using var app = new VerificationFactory();
        var email = $"verify-{Guid.NewGuid():N}@test.invalid";
        var (client, _) = await RegisterMerchant(app, email);
        var firstCode = app.Notifier.Sent.Single().Code;

        // Unknown email: identical 200 body, nothing sent.
        var unknown = await client.PostAsJsonAsync("/api/auth/resend-verification", new { email = "nobody@test.invalid" });
        Assert.Equal(HttpStatusCode.OK, unknown.StatusCode);

        // Immediate resend: same answer, but cooldown suppresses delivery.
        var again = await client.PostAsJsonAsync("/api/auth/resend-verification", new { email });
        Assert.Equal(HttpStatusCode.OK, again.StatusCode);
        Assert.Equal(await unknown.Content.ReadAsStringAsync(), await again.Content.ReadAsStringAsync());
        Assert.Single(app.Notifier.Sent);

        // After the cooldown, a new code is issued and the old one dies.
        await app.WithDb(async db =>
        {
            var store = await db.Stores.FirstAsync(s => s.Email == email);
            store.EmailVerificationCodeSentAt = DateTime.UtcNow.AddMinutes(-5);
            await db.SaveChangesAsync();
        });
        var third = await client.PostAsJsonAsync("/api/auth/resend-verification", new { email });
        Assert.Equal(HttpStatusCode.OK, third.StatusCode);
        Assert.Equal(2, app.Notifier.Sent.Count);
        var newCode = app.Notifier.Sent[1].Code;

        var oldAttempt = await client.PostAsJsonAsync("/api/auth/verify-email", new { email, code = firstCode });
        if (newCode != firstCode)
        {
            Assert.Equal(HttpStatusCode.BadRequest, oldAttempt.StatusCode);
        }
        var newAttempt = await client.PostAsJsonAsync("/api/auth/verify-email", new { email, code = newCode });
        Assert.Equal(HttpStatusCode.OK, newAttempt.StatusCode);
    }

    [Fact]
    public async Task Unverified_merchant_cannot_request_paid_upgrade_until_verified()
    {
        await using var app = new VerificationFactory();
        var email = $"verify-{Guid.NewGuid():N}@test.invalid";
        var (client, token) = await RegisterMerchant(app, email);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var upgrade = new
        {
            planType = "Pro",
            billingCycle = "Monthly",
            paymentMethod = "VodafoneCash",
            transactionId = "TX123456789"
        };

        var blocked = await client.PostAsJsonAsync("/api/merchant/billing/upgrade-request", upgrade);
        Assert.Equal(HttpStatusCode.Forbidden, blocked.StatusCode);
        Assert.Contains("EMAIL_NOT_VERIFIED", await blocked.Content.ReadAsStringAsync());

        var code = app.Notifier.Sent.Single().Code;
        var verify = await client.PostAsJsonAsync("/api/auth/verify-email", new { email, code });
        Assert.Equal(HttpStatusCode.OK, verify.StatusCode);

        var allowed = await client.PostAsJsonAsync("/api/merchant/billing/upgrade-request", upgrade);
        Assert.Equal(HttpStatusCode.OK, allowed.StatusCode);
    }
}

/// <summary>
/// Email-layer unit tests: shared Arabic RTL templates (including the
/// invitation template — the product has no team/invite feature yet, so the
/// template is the tested email-layer half of that flow) and the logging fake.
/// </summary>
public class EmailLayerTests
{
    [Fact]
    public void Verification_template_is_rtl_and_carries_code_and_link()
    {
        var msg = EmailTemplates.VerificationCode("أحمد", "123456", "https://example.test/verify-email?code=123456", 30);
        Assert.Contains("123456", msg.HtmlBody);
        Assert.Contains("dir=\"rtl\"", msg.HtmlBody);
        Assert.Contains("https://example.test/verify-email?code=123456", msg.TextBody);
    }

    [Fact]
    public void Password_reset_template_carries_link()
    {
        var msg = EmailTemplates.PasswordReset("أحمد", "https://example.test/reset-password?token=abc", 60);
        Assert.Contains("reset-password?token=abc", msg.HtmlBody);
        Assert.Contains("dir=\"rtl\"", msg.HtmlBody);
    }

    [Fact]
    public void Invitation_template_carries_inviter_store_and_link()
    {
        var msg = EmailTemplates.Invitation("سارة", "متجر النور", "https://example.test/invite/xyz", 7);
        Assert.Contains("سارة", msg.HtmlBody);
        Assert.Contains("متجر النور", msg.HtmlBody);
        Assert.Contains("https://example.test/invite/xyz", msg.HtmlBody);
        Assert.Contains("dir=\"rtl\"", msg.HtmlBody);
    }

    [Fact]
    public void Templates_escape_user_supplied_html()
    {
        var msg = EmailTemplates.Invitation("<script>alert(1)</script>", "x", "https://example.test/i", 7);
        Assert.DoesNotContain("<script>alert(1)</script>", msg.HtmlBody);
        Assert.Contains("&lt;script&gt;", msg.HtmlBody);
    }

    [Fact]
    public async Task Logging_sender_completes_without_a_provider()
    {
        var sender = new LoggingEmailSender(NullLogger<LoggingEmailSender>.Instance);
        await sender.SendAsync("a@b.test", "A", "Subject", "<p>hi</p>", "hi");
    }
}
