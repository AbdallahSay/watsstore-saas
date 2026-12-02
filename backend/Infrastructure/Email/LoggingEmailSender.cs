using Microsoft.Extensions.Logging;

namespace WatsStore.Api.Infrastructure.Email
{
    /// <summary>
    /// Dev/test fake <see cref="IEmailSender"/>: delivers nothing, but logs the
    /// full message — including verification codes and links — so local and
    /// staging flows can be exercised end-to-end without a real provider.
    /// Selected via Email:Provider = "Log", or automatically when the provider
    /// is "Auto" and no Brevo API key is configured.
    /// </summary>
    public sealed class LoggingEmailSender : IEmailSender
    {
        private readonly ILogger<LoggingEmailSender> _logger;

        public LoggingEmailSender(ILogger<LoggingEmailSender> logger)
        {
            _logger = logger;
        }

        public Task SendAsync(
            string toEmail,
            string toName,
            string subject,
            string htmlBody,
            string? plainText = null,
            CancellationToken cancellationToken = default)
        {
            _logger.LogInformation(
                "[FAKE EMAIL] To: {ToEmail} ({ToName}) | Subject: {Subject} | Text: {Text}",
                toEmail, toName, subject, plainText ?? htmlBody);
            return Task.CompletedTask;
        }
    }
}
