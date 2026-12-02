using System;
using System.Security.Cryptography;
using System.Text;

namespace WatsStore.Api.Infrastructure.Utils
{
    /// <summary>
    /// Helpers for merchant password-recovery tokens.
    /// The raw token is only ever sent to the merchant (inside the reset link);
    /// the database stores its SHA-256 hash, so a database leak does not leak
    /// usable recovery tokens. Verification compares hashes in constant time.
    /// </summary>
    public static class PasswordResetTokens
    {
        public static string GenerateRawToken()
        {
            var bytes = RandomNumberGenerator.GetBytes(32);
            return Base64UrlEncode(bytes);
        }

        public static string HashToken(string rawToken)
        {
            var hash = SHA256.HashData(Encoding.UTF8.GetBytes(rawToken.Trim()));
            return Convert.ToHexString(hash);
        }

        public static bool Verify(string rawToken, string? storedHash)
        {
            if (string.IsNullOrWhiteSpace(rawToken) || string.IsNullOrWhiteSpace(storedHash))
                return false;

            var candidate = HashToken(rawToken);
            var candidateBytes = Encoding.UTF8.GetBytes(candidate);
            var storedBytes = Encoding.UTF8.GetBytes(storedHash);
            return candidateBytes.Length == storedBytes.Length
                   && CryptographicOperations.FixedTimeEquals(candidateBytes, storedBytes);
        }

        private static string Base64UrlEncode(byte[] bytes)
        {
            return Convert.ToBase64String(bytes)
                .TrimEnd('=')
                .Replace('+', '-')
                .Replace('/', '_');
        }
    }
}
