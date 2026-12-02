using System.Net;

namespace WatsStore.Api.Infrastructure.Email
{
    /// <summary>A fully rendered transactional email.</summary>
    public sealed record EmailMessage(string Subject, string HtmlBody, string TextBody);

    /// <summary>
    /// Arabic RTL templates for every transactional email the platform sends.
    /// One shared layout so verification, recovery and invitation messages all
    /// look like the same product. User-supplied values are always HTML-encoded.
    /// </summary>
    public static class EmailTemplates
    {
        private static string Layout(string title, string bodyHtml)
        {
            return
                "<div dir=\"rtl\" lang=\"ar\" style=\"font-family:sans-serif;background:#f8fafc;padding:24px\">" +
                "<div style=\"max-width:560px;margin:0 auto;background:#ffffff;border-radius:16px;padding:32px;border:1px solid #e2e8f0\">" +
                "<h2 style=\"color:#059669;margin:0 0 16px\">WatsStore</h2>" +
                $"<h3 style=\"margin:0 0 12px;color:#0f172a\">{title}</h3>" +
                bodyHtml +
                "<p style=\"color:#94a3b8;font-size:12px;margin-top:24px\">هذه رسالة آلية من منصة WatsStore — لا ترد عليها مباشرة.</p>" +
                "</div></div>";
        }

        private static string Button(string url, string label)
        {
            return $"<p><a href=\"{WebUtility.HtmlEncode(url)}\" style=\"display:inline-block;padding:12px 24px;background:#10B981;color:#fff;border-radius:8px;text-decoration:none;font-weight:bold\">{label}</a></p>";
        }

        private static string SafeName(string? name, string fallback = "تاجرنا العزيز")
        {
            return WebUtility.HtmlEncode(string.IsNullOrWhiteSpace(name) ? fallback : name.Trim());
        }

        /// <summary>Registration email verification: 6-digit code plus a one-click link.</summary>
        public static EmailMessage VerificationCode(string? ownerName, string code, string verifyLink, int lifetimeMinutes)
        {
            var safeCode = WebUtility.HtmlEncode(code);
            var html = Layout("تأكيد البريد الإلكتروني",
                $"<p>أهلاً {SafeName(ownerName)}،</p>" +
                "<p>شكراً لتسجيلك في WatsStore. استخدم رمز التأكيد التالي لتفعيل بريدك الإلكتروني:</p>" +
                $"<p style=\"font-size:32px;font-weight:bold;letter-spacing:6px;color:#059669;text-align:center\">{safeCode}</p>" +
                $"<p>الرمز صالح لمدة {lifetimeMinutes} دقيقة ويُستخدم مرة واحدة فقط. أو يمكنك التأكيد مباشرة من الزر التالي:</p>" +
                Button(verifyLink, "تأكيد البريد الإلكتروني") +
                "<p>إذا لم تُنشئ هذا الحساب، تجاهل هذه الرسالة.</p>");
            var text = $"تأكيد بريد WatsStore: رمز التأكيد هو {code} — صالح لمدة {lifetimeMinutes} دقيقة. أو افتح الرابط: {verifyLink} — إذا لم تُنشئ هذا الحساب تجاهل الرسالة.";
            return new EmailMessage("رمز تأكيد البريد الإلكتروني — WatsStore", html, text);
        }

        /// <summary>Password recovery link (Phase 1 flow, now on the shared layout).</summary>
        public static EmailMessage PasswordReset(string? ownerName, string resetLink, int lifetimeMinutes)
        {
            var html = Layout("استعادة كلمة المرور",
                $"<p>أهلاً {SafeName(ownerName)}،</p>" +
                $"<p>وصلنا طلب لاستعادة كلمة مرور حساب متجرك. اضغط الزر التالي خلال {lifetimeMinutes} دقيقة لإنشاء كلمة مرور جديدة:</p>" +
                Button(resetLink, "إعادة تعيين كلمة المرور") +
                "<p>إذا لم تطلب ذلك، تجاهل هذه الرسالة — لن يتغير حسابك.</p>");
            var text = $"استعادة كلمة مرور WatsStore: افتح الرابط التالي خلال {lifetimeMinutes} دقيقة لإنشاء كلمة مرور جديدة: {resetLink} — إذا لم تطلب ذلك تجاهل الرسالة.";
            return new EmailMessage("استعادة كلمة مرور حساب متجرك — WatsStore", html, text);
        }

        /// <summary>
        /// Invitation email. The product has no team/invite feature yet; this
        /// template is the email-layer half of that flow, ready to be called by
        /// a future invitation endpoint and covered by template tests today.
        /// </summary>
        public static EmailMessage Invitation(string? inviterName, string? storeName, string inviteLink, int lifetimeDays)
        {
            var safeStore = SafeName(storeName, "متجر على WatsStore");
            var html = Layout("دعوة للانضمام إلى متجر",
                $"<p>أهلاً،</p>" +
                $"<p>دعاك {SafeName(inviterName)} للانضمام إلى <strong>{safeStore}</strong> على منصة WatsStore. اضغط الزر التالي لقبول الدعوة:</p>" +
                Button(inviteLink, "قبول الدعوة") +
                $"<p>الدعوة صالحة لمدة {lifetimeDays} أيام. إذا لم تتوقع هذه الرسالة، تجاهلها.</p>");
            var text = $"دعوة WatsStore: دعاك {inviterName} للانضمام إلى {storeName}. اقبل الدعوة من الرابط: {inviteLink} — الدعوة صالحة لمدة {lifetimeDays} أيام.";
            return new EmailMessage("دعوة للانضمام إلى متجر على WatsStore", html, text);
        }
    }
}
