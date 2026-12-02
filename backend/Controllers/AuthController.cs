using System;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using WatsStore.Api.Domain.Entities;
using WatsStore.Api.DTOs;
using WatsStore.Api.Infrastructure.Data;
using WatsStore.Api.Infrastructure.Email;
using WatsStore.Api.Infrastructure.Utils;

namespace WatsStore.Api.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    [EnableRateLimiting("auth-policy")]
    public class AuthController : ControllerBase
    {
        private readonly AppDbContext _db;
        private readonly IJwtTokenGenerator _jwtTokenGenerator;
        private readonly IPasswordResetNotifier _resetNotifier;
        private readonly PasswordResetOptions _resetOptions;
        private readonly IEmailVerificationNotifier _verificationNotifier;
        private readonly EmailVerificationOptions _verificationOptions;
        private readonly EmailOptions _emailOptions;
        private readonly ILogger<AuthController> _logger;

        public AuthController(
            AppDbContext db,
            IJwtTokenGenerator jwtTokenGenerator,
            IPasswordResetNotifier resetNotifier,
            IOptions<PasswordResetOptions> resetOptions,
            IEmailVerificationNotifier verificationNotifier,
            IOptions<EmailVerificationOptions> verificationOptions,
            IOptions<EmailOptions> emailOptions,
            ILogger<AuthController> logger)
        {
            _db = db;
            _jwtTokenGenerator = jwtTokenGenerator;
            _resetNotifier = resetNotifier;
            _resetOptions = resetOptions.Value;
            _verificationNotifier = verificationNotifier;
            _verificationOptions = verificationOptions.Value;
            _emailOptions = emailOptions.Value;
            _logger = logger;
        }

        /// <summary>
        /// Issues a fresh verification code for the store (invalidating any
        /// previous one), stores only its hash, and delivers it by email.
        /// Caller must have saved the store already or save right after.
        /// </summary>
        private async Task IssueVerificationCodeAsync(Store store)
        {
            var code = EmailVerificationCodes.GenerateSixDigitCode();
            var lifetimeMinutes = _verificationOptions.CodeLifetimeMinutes > 0 ? _verificationOptions.CodeLifetimeMinutes : 30;
            store.EmailVerificationCodeHash = PasswordResetTokens.HashToken(code);
            store.EmailVerificationCodeExpiresAt = DateTime.UtcNow.AddMinutes(lifetimeMinutes);
            store.EmailVerificationCodeSentAt = DateTime.UtcNow;
            await _db.SaveChangesAsync();

            var baseUrl = !string.IsNullOrWhiteSpace(_emailOptions.PublicBaseUrl)
                ? _emailOptions.PublicBaseUrl.Trim().TrimEnd('/')
                : (_resetOptions.PublicBaseUrl ?? string.Empty).Trim().TrimEnd('/');
            var verifyLink = !string.IsNullOrWhiteSpace(baseUrl)
                ? $"{baseUrl}/verify-email?email={Uri.EscapeDataString(store.Email)}&code={code}"
                : $"/verify-email?email={Uri.EscapeDataString(store.Email)}&code={code}";
            await _verificationNotifier.SendVerificationCodeAsync(store.Email, store.OwnerName, code, verifyLink);
        }

        [HttpPost("register")]
        public async Task<IActionResult> Register([FromBody] RegisterRequest request)
        {
            if (!ModelState.IsValid)
                return BadRequest(ModelState);

            var normalizedEmail = request.Email.Trim().ToLowerInvariant();

            // Check if email exists
            if (await _db.Stores.AnyAsync(s => s.Email == normalizedEmail))
            {
                return BadRequest(new { message = "البريد الإلكتروني مسجل بالفعل. يرجى تسجيل الدخول أو استخدام بريد آخر." });
            }

            // Validate Egyptian WhatsApp mobile number
            if (!SlugGenerator.IsValidEgyptianMobile(request.WhatsAppNumber))
            {
                return BadRequest(new { message = "رقم هاتف الواتساب غير صالح. يرجى إدخال رقم محمول مصري صحيح (مثال: 01012345678 أو 011/012/015)." });
            }

            var cleanOwnerName = Sanitizer.Sanitize(request.OwnerName, 100);
            var cleanStoreName = Sanitizer.Sanitize(request.StoreName, 100);
            var cleanCategory = Sanitizer.Sanitize(request.BusinessCategory, 50);
            var cleanCity = Sanitizer.Sanitize(request.City, 50);

            // Generate unique slug from StoreName
            var baseSlug = SlugGenerator.GenerateSlug(cleanStoreName);
            var slug = baseSlug;
            int counter = 1;
            while (await _db.Stores.AnyAsync(s => s.Slug == slug))
            {
                slug = $"{baseSlug}-{counter++}";
            }

            // Generate unique public code
            string publicCode;
            do
            {
                publicCode = SlugGenerator.GeneratePublicCode(10);
            } while (await _db.Stores.AnyAsync(s => s.PublicCode == publicCode));

            // Normalize WhatsApp phone
            var normalizedPhone = SlugGenerator.NormalizeEgyptianPhone(request.WhatsAppNumber);

            var store = new Store
            {
                Id = Guid.NewGuid(),
                OwnerName = cleanOwnerName,
                Email = normalizedEmail,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.Password),
                StoreName = cleanStoreName,
                Slug = slug,
                PublicCode = publicCode,
                WhatsAppNumber = normalizedPhone,
                BusinessCategory = cleanCategory,
                City = cleanCity,
                ThemeColor = "#10B981",
                Currency = "ج.م",
                DeliveryFee = 0.00m,
                PlanType = "Free",
                IsActive = true,
                CreatedAt = DateTime.UtcNow,
                SeoTitle = $"{cleanStoreName} | تسوق أونلاين عبر الواتساب في {cleanCity}",
                SeoDescription = $"تصفح كتالوج ومنتجات {cleanStoreName} في {cleanCity}. اطلب مباشرة وبأفضل الأسعار عبر الواتساب مع التوصيل السريع."
            };

            // Add default category "الأكثر مبيعاً"
            var defaultCategory = new Category
            {
                StoreId = store.Id,
                Name = "الأكثر مبيعاً",
                SortOrder = 1,
                IsActive = true
            };
            store.Categories.Add(defaultCategory);

            _db.Stores.Add(store);
            await _db.SaveChangesAsync();

            // New stores start unverified: the merchant can log in and set up
            // the store immediately, but paid-plan activation requires a
            // verified email (enforced in MerchantBillingController).
            await IssueVerificationCodeAsync(store);

            var token = _jwtTokenGenerator.GenerateToken(store);

            return Ok(new AuthResponse
            {
                Token = token,
                EmailVerified = false,
                StoreId = store.Id,
                StoreName = store.StoreName,
                OwnerName = store.OwnerName,
                Slug = store.Slug,
                PublicCode = store.PublicCode,
                PlanType = store.PlanType,
                Email = store.Email,
                WhatsAppNumber = store.WhatsAppNumber,
                ThemeColor = store.ThemeColor,
                Currency = store.Currency,
                City = store.City,
                BusinessCategory = store.BusinessCategory
            });
        }

        // One identical answer for every outcome (registered or not, active or
        // not) so this endpoint can never be used to enumerate merchant emails.
        private static readonly object ForgotPasswordAnswer = new
        {
            message = "إذا كان هذا البريد مسجلاً لدينا، ستصلك رسالة تحتوي على رابط لإعادة تعيين كلمة المرور خلال دقائق."
        };

        [HttpPost("forgot-password")]
        public async Task<IActionResult> ForgotPassword([FromBody] ForgotPasswordRequest request)
        {
            if (!ModelState.IsValid)
                return BadRequest(ModelState);

            var normalizedEmail = request.Email.Trim().ToLowerInvariant();
            var store = await _db.Stores.FirstOrDefaultAsync(s => s.Email == normalizedEmail);

            if (store != null && store.IsActive)
            {
                var rawToken = PasswordResetTokens.GenerateRawToken();
                var lifetimeMinutes = _resetOptions.TokenLifetimeMinutes > 0 ? _resetOptions.TokenLifetimeMinutes : 60;
                store.PasswordResetTokenHash = PasswordResetTokens.HashToken(rawToken);
                store.PasswordResetTokenExpiresAt = DateTime.UtcNow.AddMinutes(lifetimeMinutes);
                await _db.SaveChangesAsync();

                var baseUrl = (_resetOptions.PublicBaseUrl ?? string.Empty).Trim().TrimEnd('/');
                if (!string.IsNullOrWhiteSpace(baseUrl))
                {
                    var link = $"{baseUrl}/reset-password?token={Uri.EscapeDataString(rawToken)}&email={Uri.EscapeDataString(store.Email)}";
                    await _resetNotifier.SendResetLinkAsync(store.Email, store.OwnerName, link);
                }
                else
                {
                    _logger.LogWarning(
                        "Password reset requested for {Email} but PasswordReset:PublicBaseUrl is not configured; no link was delivered.",
                        store.Email);
                }
            }

            return Ok(ForgotPasswordAnswer);
        }

        [HttpPost("reset-password")]
        public async Task<IActionResult> ResetPassword([FromBody] ResetPasswordRequest request)
        {
            if (!ModelState.IsValid)
                return BadRequest(ModelState);

            var genericFailure = BadRequest(new { message = "رابط الاستعادة غير صالح أو منتهي الصلاحية. يرجى طلب رابط جديد." });

            var normalizedEmail = request.Email.Trim().ToLowerInvariant();
            var store = await _db.Stores.FirstOrDefaultAsync(s => s.Email == normalizedEmail);

            if (store == null || !store.IsActive)
                return genericFailure;

            if (store.PasswordResetTokenExpiresAt == null || store.PasswordResetTokenExpiresAt.Value < DateTime.UtcNow)
                return genericFailure;

            if (!PasswordResetTokens.Verify(request.Token, store.PasswordResetTokenHash))
                return genericFailure;

            store.PasswordHash = BCrypt.Net.BCrypt.HashPassword(request.NewPassword);
            // Single-use: the token dies the moment it succeeds.
            store.PasswordResetTokenHash = null;
            store.PasswordResetTokenExpiresAt = null;
            await _db.SaveChangesAsync();

            return Ok(new { message = "تم تعيين كلمة المرور الجديدة بنجاح. يمكنك الآن تسجيل الدخول بها." });
        }

        [HttpPost("login")]
        public async Task<IActionResult> Login([FromBody] LoginRequest request)
        {
            if (!ModelState.IsValid)
                return BadRequest(ModelState);

            var normalizedEmail = request.Email.Trim().ToLowerInvariant();
            var store = await _db.Stores
                .FirstOrDefaultAsync(s => s.Email == normalizedEmail);

            if (store == null || !BCrypt.Net.BCrypt.Verify(request.Password, store.PasswordHash))
            {
                return Unauthorized(new { message = "بيانات الدخول غير صحيحة. يرجى التأكد من البريد الإلكتروني وكلمة المرور." });
            }

            if (!store.IsActive)
            {
                return StatusCode(403, new { message = "تم تعطيل هذا الحساب. يرجى التواصل مع إدارة المنصة." });
            }

            var token = _jwtTokenGenerator.GenerateToken(store);

            return Ok(new AuthResponse
            {
                Token = token,
                EmailVerified = store.IsEmailVerified,
                StoreId = store.Id,
                StoreName = store.StoreName,
                OwnerName = store.OwnerName,
                Slug = store.Slug,
                PublicCode = store.PublicCode,
                PlanType = store.PlanType,
                Email = store.Email,
                WhatsAppNumber = store.WhatsAppNumber,
                ThemeColor = store.ThemeColor,
                Currency = store.Currency,
                City = store.City,
                BusinessCategory = store.BusinessCategory
            });
        }

        // One identical answer for every outcome so resend can never be used
        // to enumerate merchant emails (same rule as forgot-password).
        private static readonly object ResendVerificationAnswer = new
        {
            message = "إذا كان هذا البريد مسجلاً وغير مؤكد بعد، سيصلك رمز تأكيد جديد خلال دقائق."
        };

        [HttpPost("verify-email")]
        public async Task<IActionResult> VerifyEmail([FromBody] VerifyEmailRequest request)
        {
            if (!ModelState.IsValid)
                return BadRequest(ModelState);

            var genericFailure = BadRequest(new { message = "رمز التأكيد غير صالح أو منتهي الصلاحية. يرجى طلب رمز جديد." });

            var normalizedEmail = request.Email.Trim().ToLowerInvariant();
            var store = await _db.Stores.FirstOrDefaultAsync(s => s.Email == normalizedEmail);

            if (store == null || !store.IsActive)
                return genericFailure;

            if (store.IsEmailVerified)
                return Ok(new { message = "هذا البريد مؤكد بالفعل. يمكنك تسجيل الدخول.", emailVerified = true });

            if (store.EmailVerificationCodeExpiresAt == null || store.EmailVerificationCodeExpiresAt.Value < DateTime.UtcNow)
                return genericFailure;

            if (!PasswordResetTokens.Verify(request.Code.Trim(), store.EmailVerificationCodeHash))
                return genericFailure;

            store.EmailVerifiedAt = DateTime.UtcNow;
            // Single-use: the code dies the moment it succeeds.
            store.EmailVerificationCodeHash = null;
            store.EmailVerificationCodeExpiresAt = null;
            await _db.SaveChangesAsync();

            return Ok(new { message = "تم تأكيد بريدك الإلكتروني بنجاح. شكراً لك!", emailVerified = true });
        }

        [HttpPost("resend-verification")]
        public async Task<IActionResult> ResendVerification([FromBody] ResendVerificationRequest request)
        {
            if (!ModelState.IsValid)
                return BadRequest(ModelState);

            var normalizedEmail = request.Email.Trim().ToLowerInvariant();
            var store = await _db.Stores.FirstOrDefaultAsync(s => s.Email == normalizedEmail);

            if (store != null && store.IsActive && !store.IsEmailVerified)
            {
                var cooldownSeconds = _verificationOptions.ResendCooldownSeconds > 0 ? _verificationOptions.ResendCooldownSeconds : 60;
                var lastSent = store.EmailVerificationCodeSentAt;
                if (lastSent == null || lastSent.Value.AddSeconds(cooldownSeconds) <= DateTime.UtcNow)
                {
                    await IssueVerificationCodeAsync(store);
                }
                else
                {
                    _logger.LogInformation(
                        "Verification resend for {Email} suppressed by cooldown ({Seconds}s).",
                        store.Email, cooldownSeconds);
                }
            }

            return Ok(ResendVerificationAnswer);
        }
    }
}
