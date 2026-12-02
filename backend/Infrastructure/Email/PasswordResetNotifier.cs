using System;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace WatsStore.Api.Infrastructure.Email
{
    /// <summary>
    /// Configuration for merchant password recovery.
    /// Bound from the "PasswordReset" configuration section.
    /// </summary>
    public sealed class PasswordResetOptions
    {
        /// <summary>
        /// Public base URL of the frontend, used to build the reset link
        /// (e.g. "https://watsstore.com"). The reset page lives at
        /// "{PublicBaseUrl}/reset-password". When empty, links cannot be
        /// delivered and recovery requests are logged instead of sent.
        /// </summary>
        public string PublicBaseUrl { get; set; } = string.Empty;

        /// <summary>How long a reset token stays valid. Default: 60 minutes.</summary>
        public int TokenLifetimeMinutes { get; set; } = 60;
    }

    /// <summary>
    /// Delivers a password-reset link to a merchant. Abstracted so the delivery
    /// channel (email today, WhatsApp/SMS later) can change without touching
    /// the auth flow, and so tests can capture links without a real provider.
    /// Implementations must never throw for delivery failures: the auth
    /// endpoint answers identically whether or not delivery succeeded,
    /// to avoid leaking which emails are registered.
    /// </summary>
    public interface IPasswordResetNotifier
    {
        Task SendResetLinkAsync(string toEmail, string toName, string resetLink, CancellationToken cancellationToken = default);
    }

    /// <summary>
    /// Email delivery via the existing <see cref="IEmailSender"/> (Brevo).
    /// The email sender is resolved lazily because its implementation throws
    /// when the provider API key is not configured; in that case the reset
    /// link is logged as undeliverable and the request still succeeds silently.
    /// </summary>
    public sealed class EmailPasswordResetNotifier : IPasswordResetNotifier
    {
        private readonly IServiceProvider _services;
        private readonly ILogger<EmailPasswordResetNotifier> _logger;

        public EmailPasswordResetNotifier(IServiceProvider services, ILogger<EmailPasswordResetNotifier> logger)
        {
            _services = services;
            _logger = logger;
        }

        public async Task SendResetLinkAsync(string toEmail, string toName, string resetLink, CancellationToken cancellationToken = default)
        {
            try
            {
                var sender = _services.GetRequiredService<IEmailSender>();
                var safeName = string.IsNullOrWhiteSpace(toName) ? "تاجرنا العزيز" : toName;
                var html =
                    "<div dir=\"rtl\" style=\"font-family:sans-serif\">" +
                    $"<h2>استعادة كلمة مرور WatsStore</h2>" +
                    $"<p>أهلاً {System.Net.WebUtility.HtmlEncode(safeName)}،</p>" +
                    "<p>وصلنا طلب لاستعادة كلمة مرور حساب متجرك. اضغط الزر التالي خلال 60 دقيقة لإنشاء كلمة مرور جديدة:</p>" +
                    $"<p><a href=\"{resetLink}\" style=\"display:inline-block;padding:12px 24px;background:#10B981;color:#fff;border-radius:8px;text-decoration:none\">إعادة تعيين كلمة المرور</a></p>" +
                    "<p>إذا لم تطلب ذلك، تجاهل هذه الرسالة — لن يتغير حسابك.</p>" +
                    "</div>";
                var text = $"استعادة كلمة مرور WatsStore: افتح الرابط التالي خلال 60 دقيقة لإنشاء كلمة مرور جديدة: {resetLink} — إذا لم تطلب ذلك تجاهل الرسالة.";

                await sender.SendAsync(toEmail, safeName, "استعادة كلمة مرور حساب متجرك — WatsStore", html, text, cancellationToken);
            }
            catch (Exception ex)
            {
                // Never surface delivery failures to the requester (no enumeration,
                // no 500s because a mail provider is down/unconfigured).
                _logger.LogError(ex, "Password reset email could not be delivered to {Email}", toEmail);
            }
        }
    }
}
