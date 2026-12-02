namespace WatsStore.Api.Infrastructure.Email
{
    /// <summary>
    /// Transactional email configuration. Bound from the "Email" section.
    /// </summary>
    public sealed class EmailOptions
    {
        /// <summary>
        /// Which <see cref="IEmailSender"/> implementation delivers mail:
        /// "Brevo", "Smtp", "Log" (dev/test fake that only logs), or "Auto"
        /// (default: Brevo when a Brevo API key is configured, otherwise Log —
        /// so a fresh deployment never crashes or silently drops mail config).
        /// </summary>
        public string Provider { get; set; } = "Auto";

        /// <summary>
        /// Public base URL of the frontend, used to build links inside emails
        /// (verification, password reset, invitations). Falls back to the
        /// legacy "PasswordReset:PublicBaseUrl" setting when empty.
        /// </summary>
        public string PublicBaseUrl { get; set; } = string.Empty;
    }

    /// <summary>SMTP provider configuration. Bound from the "Smtp" section.</summary>
    public sealed class SmtpOptions
    {
        public string Host { get; set; } = string.Empty;
        public int Port { get; set; } = 587;
        public bool EnableSsl { get; set; } = true;
        public string Username { get; set; } = string.Empty;
        public string Password { get; set; } = string.Empty;
        public string SenderEmail { get; set; } = string.Empty;
        public string SenderName { get; set; } = "WatsStore";
    }

    /// <summary>
    /// Email-verification configuration. Bound from the "EmailVerification" section.
    /// </summary>
    public sealed class EmailVerificationOptions
    {
        /// <summary>How long a verification code stays valid. Default: 30 minutes.</summary>
        public int CodeLifetimeMinutes { get; set; } = 30;

        /// <summary>Minimum seconds between two verification-code sends to the same store.</summary>
        public int ResendCooldownSeconds { get; set; } = 60;
    }
}
