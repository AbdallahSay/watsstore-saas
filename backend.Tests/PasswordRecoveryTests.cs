using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using WatsStore.Api.Domain.Entities;
using WatsStore.Api.Infrastructure.Email;
using WatsStore.Api.Infrastructure.Utils;
using Xunit;

namespace WatsStore.Tests;

/// <summary>Captures reset links instead of delivering them.</summary>
public sealed class CapturingResetNotifier : IPasswordResetNotifier
{
    public List<(string Email, string Link)> Sent { get; } = new();

    public Task SendResetLinkAsync(string toEmail, string toName, string resetLink, CancellationToken cancellationToken = default)
    {
        Sent.Add((toEmail, resetLink));
        return Task.CompletedTask;
    }
}

public sealed class RecoveryFactory : CommerceFactory
{
    public CapturingResetNotifier Notifier { get; } = new();

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.UseSetting("PasswordReset:PublicBaseUrl", "https://example.test");
        builder.ConfigureServices(services =>
        {
            services.RemoveAll<IPasswordResetNotifier>();
            services.AddSingleton<IPasswordResetNotifier>(Notifier);
        });
    }

    public async Task<Store> SeedMerchant(string password)
    {
        var (store, _) = await Seed();
        await WithDb(async db =>
        {
            var s = await db.Stores.FirstAsync(x => x.Id == store.Id);
            s.PasswordHash = BCrypt.Net.BCrypt.HashPassword(password);
            await db.SaveChangesAsync();
        });
        return store;
    }
}

public class PasswordRecoveryTests
{
    private static string ExtractToken(string link)
    {
        var query = new Uri(link).Query.TrimStart('?');
        foreach (var pair in query.Split('&'))
        {
            var kv = pair.Split('=', 2);
            if (kv[0] == "token") return Uri.UnescapeDataString(kv[1]);
        }
        throw new InvalidOperationException("No token in reset link: " + link);
    }

    [Fact]
    public async Task Forgot_password_never_reveals_whether_email_exists()
    {
        await using var app = new RecoveryFactory();
        var store = await app.SeedMerchant("old-password-1");
        var client = app.CreateClient();

        var unknown = await client.PostAsJsonAsync("/api/auth/forgot-password", new { email = "nobody@test.invalid" });
        var known = await client.PostAsJsonAsync("/api/auth/forgot-password", new { email = store.Email });

        Assert.Equal(HttpStatusCode.OK, unknown.StatusCode);
        Assert.Equal(HttpStatusCode.OK, known.StatusCode);
        Assert.Equal(await unknown.Content.ReadAsStringAsync(), await known.Content.ReadAsStringAsync());

        // Exactly one delivery: the real merchant. The link carries a raw token,
        // the database only stores its hash.
        var delivery = Assert.Single(app.Notifier.Sent);
        Assert.Equal(store.Email, delivery.Email);
        var rawToken = ExtractToken(delivery.Link);
        await app.WithDb(async db =>
        {
            var s = await db.Stores.FirstAsync(x => x.Id == store.Id);
            Assert.NotNull(s.PasswordResetTokenHash);
            Assert.NotEqual(rawToken, s.PasswordResetTokenHash);
            Assert.Equal(PasswordResetTokens.HashToken(rawToken), s.PasswordResetTokenHash);
            Assert.True(s.PasswordResetTokenExpiresAt > DateTime.UtcNow);
        });
    }

    [Fact]
    public async Task Reset_password_works_once_and_new_password_logs_in()
    {
        await using var app = new RecoveryFactory();
        var store = await app.SeedMerchant("old-password-1");
        var client = app.CreateClient();

        await client.PostAsJsonAsync("/api/auth/forgot-password", new { email = store.Email });
        var rawToken = ExtractToken(app.Notifier.Sent.Single().Link);

        var wrong = await client.PostAsJsonAsync("/api/auth/reset-password",
            new { email = store.Email, token = "not-the-token", newPassword = "new-password-1" });
        Assert.Equal(HttpStatusCode.BadRequest, wrong.StatusCode);

        var reset = await client.PostAsJsonAsync("/api/auth/reset-password",
            new { email = store.Email, token = rawToken, newPassword = "new-password-1" });
        Assert.Equal(HttpStatusCode.OK, reset.StatusCode);

        // Single-use: replaying the same token must fail.
        var replay = await client.PostAsJsonAsync("/api/auth/reset-password",
            new { email = store.Email, token = rawToken, newPassword = "another-password-1" });
        Assert.Equal(HttpStatusCode.BadRequest, replay.StatusCode);

        var login = await client.PostAsJsonAsync("/api/auth/login",
            new { email = store.Email, password = "new-password-1" });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);

        var oldLogin = await client.PostAsJsonAsync("/api/auth/login",
            new { email = store.Email, password = "old-password-1" });
        Assert.Equal(HttpStatusCode.Unauthorized, oldLogin.StatusCode);
    }

    [Fact]
    public async Task Reset_password_rejects_expired_token()
    {
        await using var app = new RecoveryFactory();
        var store = await app.SeedMerchant("old-password-1");
        var client = app.CreateClient();

        await client.PostAsJsonAsync("/api/auth/forgot-password", new { email = store.Email });
        var rawToken = ExtractToken(app.Notifier.Sent.Single().Link);

        await app.WithDb(async db =>
        {
            var s = await db.Stores.FirstAsync(x => x.Id == store.Id);
            s.PasswordResetTokenExpiresAt = DateTime.UtcNow.AddMinutes(-5);
            await db.SaveChangesAsync();
        });

        var reset = await client.PostAsJsonAsync("/api/auth/reset-password",
            new { email = store.Email, token = rawToken, newPassword = "new-password-1" });
        Assert.Equal(HttpStatusCode.BadRequest, reset.StatusCode);
    }
}

public class AdminIsolationTests
{
    [Fact]
    public async Task Admin_stats_requires_admin_jwt_only()
    {
        await using var app = new CommerceFactory();
        var (store, _) = await app.Seed();

        // No credentials at all
        var anon = app.CreateClient();
        Assert.Equal(HttpStatusCode.Unauthorized,
            (await anon.GetAsync("/api/admin/stats")).StatusCode);

        // The removed static-secret header must no longer grant anything
        var keyOnly = app.CreateClient();
        keyOnly.DefaultRequestHeaders.Add("X-Admin-Key", "WatsStore_anything");
        Assert.Equal(HttpStatusCode.Unauthorized,
            (await keyOnly.GetAsync("/api/admin/stats")).StatusCode);

        // A merchant token is authenticated but not admin
        var merchant = app.Merchant(store);
        Assert.Equal(HttpStatusCode.Forbidden,
            (await merchant.GetAsync("/api/admin/stats")).StatusCode);

        // A real admin JWT works. Asserted on /plans (a lightweight settings
        // read): /stats uses aggregate queries that the SQLite test provider
        // cannot translate — it returns 500 on unmodified master too, which is
        // a pre-existing test-environment limitation, not an auth result.
        var config = new ConfigurationBuilder().AddInMemoryCollection(
            new Dictionary<string, string?> { ["Jwt:SecretKey"] = CommerceFactory.TestKey }).Build();
        var adminToken = new JwtTokenGenerator(config).GenerateAdminToken("qa-admin@test.invalid");
        var admin = app.CreateClient();
        admin.DefaultRequestHeaders.Authorization = new("Bearer", adminToken);
        Assert.Equal(HttpStatusCode.OK,
            (await admin.GetAsync("/api/admin/plans")).StatusCode);
    }

    [Fact]
    public async Task Admin_login_no_longer_accepts_a_shared_secret_key()
    {
        await using var app = new CommerceFactory();
        await app.Seed();
        var client = app.CreateClient();

        var res = await client.PostAsJsonAsync("/api/admin/login",
            new { secretKey = "WatsStore_whatever-was-configured" });
        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }
}
