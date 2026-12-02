using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace WatsStore.Api.Infrastructure.Email
{
    /// <summary>
    /// Delivers email-verification codes to merchants. Abstracted like
    /// <see cref="IPasswordResetNotifier"/> so tests can capture codes without
    /// a real provider, and so the channel can change later.
    /// Implementations must never throw for delivery failures: registration and
    /// resend endpoints must not fail (or leak account existence) because the
    /// mail provider is down or unconfigured.
    /// </summary>
    public interface IEmailVerificationNotifier
    {
        Task SendVerificationCodeAsync(string toEmail, string toName, string code, string verifyLink, CancellationToken cancellationToken = default);
    }

    /// <summary>
    /// Email delivery via the configured <see cref="IEmailSender"/>, rendered
    /// with the shared <see cref="EmailTemplates"/> layout. The sender is
    /// resolved lazily because provider implementations may throw when their
    /// credentials are not configured; failures are logged, never thrown.
    /// </summary>
    public sealed class EmailVerificationNotifier : IEmailVerificationNotifier
    {
        private readonly IServiceProvider _services;
        private readonly EmailVerificationOptions _options;
        private readonly ILogger<EmailVerificationNotifier> _logger;

        public EmailVerificationNotifier(
            IServiceProvider services,
            IOptions<EmailVerificationOptions> options,
            ILogger<EmailVerificationNotifier> logger)
        {
            _services = services;
            _options = options.Value;
            _logger = logger;
        }

        public async Task SendVerificationCodeAsync(string toEmail, string toName, string code, string verifyLink, CancellationToken cancellationToken = default)
        {
            try
            {
                var sender = _services.GetRequiredService<IEmailSender>();
                var lifetime = _options.CodeLifetimeMinutes > 0 ? _options.CodeLifetimeMinutes : 30;
                var message = EmailTemplates.VerificationCode(toName, code, verifyLink, lifetime);
                await sender.SendAsync(toEmail, toName, message.Subject, message.HtmlBody, message.TextBody, cancellationToken);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Verification email could not be delivered to {Email}", toEmail);
            }
        }
    }
}
