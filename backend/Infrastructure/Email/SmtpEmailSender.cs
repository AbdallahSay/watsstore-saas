using System.Net;
using System.Net.Mail;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace WatsStore.Api.Infrastructure.Email
{
    /// <summary>
    /// Sends transactional email through a plain SMTP server (config
    /// alternative to Brevo, selected via Email:Provider = "Smtp").
    /// Uses the BCL SmtpClient — no new dependencies.
    /// </summary>
    public sealed class SmtpEmailSender : IEmailSender
    {
        private readonly SmtpOptions _options;
        private readonly ILogger<SmtpEmailSender> _logger;

        public SmtpEmailSender(IOptions<SmtpOptions> options, ILogger<SmtpEmailSender> logger)
        {
            _options = options.Value;
            _logger = logger;

            if (string.IsNullOrWhiteSpace(_options.Host) || string.IsNullOrWhiteSpace(_options.SenderEmail))
                throw new InvalidOperationException(
                    "SMTP is selected (Email:Provider=Smtp) but Smtp:Host / Smtp:SenderEmail are not configured.");
        }

        public async Task SendAsync(
            string toEmail,
            string toName,
            string subject,
            string htmlBody,
            string? plainText = null,
            CancellationToken cancellationToken = default)
        {
            if (string.IsNullOrWhiteSpace(toEmail))
                throw new ArgumentException("Recipient email address is required.", nameof(toEmail));

            using var message = new MailMessage
            {
                From = new MailAddress(_options.SenderEmail, _options.SenderName),
                Subject = subject,
                Body = htmlBody,
                IsBodyHtml = true,
            };
            message.To.Add(new MailAddress(toEmail, toName ?? string.Empty));
            if (!string.IsNullOrWhiteSpace(plainText))
            {
                message.AlternateViews.Add(
                    AlternateView.CreateAlternateViewFromString(plainText, null, "text/plain"));
            }

            using var client = new SmtpClient(_options.Host, _options.Port)
            {
                EnableSsl = _options.EnableSsl,
                DeliveryMethod = SmtpDeliveryMethod.Network,
            };
            if (!string.IsNullOrWhiteSpace(_options.Username))
            {
                client.Credentials = new NetworkCredential(_options.Username, _options.Password);
            }

            await client.SendMailAsync(message, cancellationToken);
            _logger.LogInformation("Email sent via SMTP. To domain: {Domain}", GetDomain(toEmail));
        }

        private static string GetDomain(string email)
        {
            var atIndex = email.LastIndexOf('@');
            return atIndex >= 0 ? email[(atIndex + 1)..] : "[unknown]";
        }
    }
}
