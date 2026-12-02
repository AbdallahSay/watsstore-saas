'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { Store as StoreIcon, Mail, AlertCircle, CheckCircle2, Home, ShieldCheck, RefreshCw, LayoutDashboard } from 'lucide-react';
import ThemeLanguageBar from '@/components/ThemeLanguageBar';
import { useLanguage } from '@/context/LanguageContext';

export default function VerifyEmailPage() {
  const router = useRouter();
  const { dir } = useLanguage();
  const isRtl = dir === 'rtl';
  // Verification parameters may arrive in the emailed link; read them lazily
  // on the client (same pattern as the reset-password page).
  const [email, setEmail] = useState(() =>
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('email') ?? '' : '');
  const [code, setCode] = useState(() =>
    typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('code') ?? '' : '');
  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  const markVerifiedLocally = () => {
    try {
      const raw = localStorage.getItem('watsstore_user');
      if (raw) {
        const parsed = JSON.parse(raw);
        parsed.emailVerified = true;
        localStorage.setItem('watsstore_user', JSON.stringify(parsed));
      }
    } catch {
      // Local copy only controls the dashboard banner; the server is the source of truth.
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (!/^\d{6}$/.test(code.trim())) {
      setErrorMsg('رمز التأكيد مكوّن من 6 أرقام. أدخله كما وصلك في البريد.');
      return;
    }
    setIsLoading(true);
    try {
      const res = await api.verifyEmail({ email: email.trim(), code: code.trim() });
      markVerifiedLocally();
      setDoneMsg(res.message);
      setTimeout(() => router.push('/dashboard'), 2000);
    } catch (err: any) {
      setErrorMsg(err.message || 'رمز التأكيد غير صالح أو منتهي الصلاحية. يرجى طلب رمز جديد.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleResend = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!email.trim()) {
      setErrorMsg('أدخل بريدك الإلكتروني أولاً حتى نرسل لك رمزاً جديداً.');
      return;
    }
    setIsResending(true);
    try {
      const res = await api.resendVerification(email.trim());
      setInfoMsg(res.message);
    } catch (err: any) {
      setErrorMsg(err.message || 'تعذر إرسال رمز جديد. حاول مرة أخرى بعد قليل.');
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div dir={dir} className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative transition-colors duration-200">
      <div className="absolute top-4 left-4 right-4 flex items-center justify-between max-w-4xl mx-auto">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-sm transition-colors"
        >
          <Home className="w-3.5 h-3.5" />
          <span>الرئيسية</span>
        </Link>
        <ThemeLanguageBar variant="navbar" />
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center mt-6">
        <Link href="/" className="inline-flex items-center gap-2 group mb-4">
          <div className="w-11 h-11 rounded-2xl bg-emerald-600 flex items-center justify-center text-white shadow-md shadow-emerald-500/20 group-hover:scale-105 transition-transform">
            <StoreIcon className="w-6 h-6" />
          </div>
          <span className="text-2xl font-black bg-gradient-to-r from-emerald-600 to-teal-700 bg-clip-text text-transparent">
            WatsStore
          </span>
        </Link>
        <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
          تأكيد البريد الإلكتروني
        </h2>
        <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
          أرسلنا رمز تأكيد مكوّناً من 6 أرقام إلى بريدك. يمكنك إكمال إعداد متجرك الآن،
          وتأكيد البريد ضروري قبل تفعيل أي باقة مدفوعة.
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md px-4 sm:px-0">
        <div className="bg-white dark:bg-slate-900 py-8 px-6 sm:px-10 rounded-3xl shadow-xl shadow-slate-200/50 dark:shadow-slate-950/60 border border-slate-200/80 dark:border-slate-800 space-y-6 transition-colors">
          {doneMsg ? (
            <div className="space-y-5 text-center">
              <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-2xl text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2 font-bold text-start">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{doneMsg}</span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                جارٍ تحويلك إلى لوحة التحكم...
              </p>
            </div>
          ) : (
            <>
              {errorMsg && (
                <div className="p-3.5 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-2xl text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2 font-bold">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}
              {infoMsg && (
                <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-2xl text-emerald-700 dark:text-emerald-300 text-xs flex items-center gap-2 font-bold">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{infoMsg}</span>
                </div>
              )}
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    البريد الإلكتروني
                  </label>
                  <div className="relative">
                    <Mail className={`w-4 h-4 text-slate-400 absolute ${isRtl ? 'right-3.5' : 'left-3.5'} top-1/2 -translate-y-1/2`} />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="merchant@example.com"
                      className={`w-full ${isRtl ? 'pr-10 pl-3.5' : 'pl-10 pr-3.5'} py-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-colors`}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    رمز التأكيد (6 أرقام)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                    className="w-full py-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 text-center text-lg font-extrabold tracking-[0.5em] focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-colors"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full mt-2 py-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-extrabold text-sm rounded-2xl shadow-lg shadow-emerald-600/25 flex items-center justify-center gap-2 transition-all hover:scale-[1.01] active:scale-[0.99]"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{isLoading ? 'جاري التأكيد...' : 'تأكيد البريد'}</span>
                </button>
              </form>
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={handleResend}
                  disabled={isResending}
                  className="inline-flex items-center gap-1.5 font-bold text-emerald-600 dark:text-emerald-400 hover:underline disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{isResending ? 'جاري الإرسال...' : 'إعادة إرسال الرمز'}</span>
                </button>
                <Link href="/dashboard" className="inline-flex items-center gap-1.5 font-bold text-slate-500 dark:text-slate-400 hover:underline">
                  <LayoutDashboard className="w-3.5 h-3.5" />
                  <span>إكمال الإعداد أولاً</span>
                </Link>
              </div>
              <p className="text-center text-[11px] text-slate-400 dark:text-slate-500">
                الرمز صالح لمدة 30 دقيقة. إذا لم تصلك الرسالة، تحقق من مجلد الرسائل غير المرغوبة (Spam).
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
