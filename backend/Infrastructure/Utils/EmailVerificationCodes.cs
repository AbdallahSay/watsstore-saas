using System;
using System.Security.Cryptography;

namespace WatsStore.Api.Infrastructure.Utils
{
    /// <summary>
    /// Generates 6-digit email verification codes. Only the code's SHA-256 hash
    /// is stored (via <see cref="PasswordResetTokens.HashToken"/>), so a database
    /// leak does not leak usable codes; verification uses the same constant-time
    /// comparison as password-reset tokens.
    /// </summary>
    public static class EmailVerificationCodes
    {
        public static string GenerateSixDigitCode()
        {
            // Rejection-free range: 0..999999 always formats to six digits.
            var value = RandomNumberGenerator.GetInt32(0, 1_000_000);
            return value.ToString("D6");
        }
    }
}
