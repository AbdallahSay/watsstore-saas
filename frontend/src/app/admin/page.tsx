'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useBrowserStorage, useBrowserReady } from '@/hooks/useBrowserStorage';
import { appSwal } from '@/lib/sweetalert';
import { useLanguage } from '@/context/LanguageContext';
import { useDialog } from '@/hooks/useDialog';
import { 
  Store as StoreIcon,
  Users,
  ShoppingBag,
  DollarSign,
  Activity,
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Trash2,
  Power,
  ExternalLink,
  Search,
  RefreshCw,
  LogOut,
  Key,
  Lock,
  Mail,
  Phone,
  TrendingUp,
  Package,
  Star,
  Eye,
  Sparkles,
  Building2,
  AlertTriangle,
  Settings,
  ArrowRight,
  Shield,
  Check,
  Crown,
  Clock,
  Save,
  Megaphone,
  Zap,
  Tag,
  Sliders,
  CreditCard,
  UserCheck,
  Copy,
  Wallet,
  Plus,
  Smartphone,
} from 'lucide-react';
import ThemeLanguageBar from '@/components/ThemeLanguageBar';
import { api } from '@/lib/api';
import AdminContext from '@/components/admin/AdminContext';
import AdminLogin from '@/components/admin/AdminLogin';
import AdminSettingsTab from '@/components/admin/AdminSettingsTab';
import AdminSubscriptionsTab from '@/components/admin/AdminSubscriptionsTab';
import AdminPricingTab from '@/components/admin/AdminPricingTab';
import AdminGatewaysTab from '@/components/admin/AdminGatewaysTab';
import AdminStoresTab from '@/components/admin/AdminStoresTab';
import AdminPlanModal from '@/components/admin/AdminPlanModal';
import { 
  AdminPlatformStats,
  AdminStoreSummary,
  PlatformPricingSettings,
  SubscriptionRequestItem,
  PaymentGatewayItem,
  GatewayAccountItem,
} from '@/types';



export default function SuperAdminPage() {
  const { t, language, dir } = useLanguage();
  const storedToken = useBrowserStorage('watsstore_admin_token');
  const [tokenOverride, setToken] = useState<string | null | undefined>();
  const token = tokenOverride === undefined ? storedToken : tokenOverride;
  const storedAdminUser = useBrowserStorage('watsstore_admin_user');
  const [adminUserOverride, setAdminUser] = useState<any>(null);
  let adminUser = adminUserOverride;
  if (!adminUser && storedAdminUser) { try { adminUser = JSON.parse(storedAdminUser); } catch { /* Invalid cached profile does not authenticate a session. */ } }
  const isInitializing = !useBrowserReady();

  // Active View Tab in Dashboard
  const [activeTab, setActiveTab] = useState<'stores' | 'subscriptions' | 'pricing' | 'gateways' | 'settings'>('stores');

  // Subscriptions Management States
  const [pendingSubscriptions, setPendingSubscriptions] = useState<SubscriptionRequestItem[]>([]);
  const [isProcessingSubId, setIsProcessingSubId] = useState<string | null>(null);

  // Pricing & Plans Settings States
  const [pricingSettings, setPricingSettings] = useState<PlatformPricingSettings>({
    proMonthlyPrice: 299,
    proAnnualPrice: 2499,
    proProductLimit: 100,
    proCouponLimit: 15,
    proAiLimit: 15,
    vipMonthlyPrice: 599,
    vipAnnualPrice: 4999,
    vipProductLimit: 9999,
    vipCouponLimit: 9999,
    vipAiLimit: 150,
    isLaunchDiscountBannerActive: true,
    launchDiscountText: '🔥 عرض الإطلاق التجاري: احصل على خصم إضافي عند الاشتراك السنوي اليوم!',
    vodafoneCashWallet: '01027150123',
    instaPayHandle: 'watsstore@instapay',
  });
  const [isSavingPricing, setIsSavingPricing] = useState(false);
  const [pricingSuccessMsg, setPricingSuccessMsg] = useState<string | null>(null);
  const [pricingErrorMsg, setPricingErrorMsg] = useState<string | null>(null);

  // Payment Gateways & Multi-Account States
  const [paymentGateways, setPaymentGateways] = useState<PaymentGatewayItem[]>([]);
  const [isSavingGateways, setIsSavingGateways] = useState(false);
  const [gatewaysSuccessMsg, setGatewaysSuccessMsg] = useState<string | null>(null);
  const [gatewaysErrorMsg, setGatewaysErrorMsg] = useState<string | null>(null);

  // Safe Array Wrappers to prevent runtime rendering exceptions
  const safePendingSubscriptions = Array.isArray(pendingSubscriptions) ? pendingSubscriptions : [];
  const safePaymentGateways = Array.isArray(paymentGateways) ? paymentGateways : [];

  // Login Form States
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Forgot Password Modal States
  const [isForgotPasswordOpen, setIsForgotPasswordOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotResetToken, setForgotResetToken] = useState('');
  const [forgotNewPassword, setForgotNewPassword] = useState('');
  const [forgotConfirmPassword, setForgotConfirmPassword] = useState('');
  const [forgotStep, setForgotStep] = useState<1 | 2>(1);
  const [isSubmittingForgot, setIsSubmittingForgot] = useState(false);
  const [forgotMessage, setForgotMessage] = useState<string | null>(null);
  const [forgotError, setForgotError] = useState<string | null>(null);

  // Change Password Form States (Inside Settings Tab)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [changePasswordSuccess, setChangePasswordSuccess] = useState<string | null>(null);
  const [changePasswordError, setChangePasswordError] = useState<string | null>(null);

  // Dashboard Data States
  const [stats, setStats] = useState<AdminPlatformStats | null>(null);
  const [stores, setStores] = useState<AdminStoreSummary[]>([]);
  const [isLoadingData, setIsLoadingData] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'free' | 'pro' | 'vip' | 'active' | 'suspended'>('all');
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Dedicated Store Plan Upgrade / Modification Modal States
  const [storeForPlanModal, setStoreForPlanModal] = useState<AdminStoreSummary | null>(null);
  const [modalSelectedPlan, setModalSelectedPlan] = useState<'Free' | 'Pro' | 'VIP'>('Free');
  const [modalDurationDays, setModalDurationDays] = useState<number>(30); // 30 (monthly) or 365 (annual)
  const [isUpdatingPlanModal, setIsUpdatingPlanModal] = useState(false);
  const planDialogRef = useDialog(!!storeForPlanModal, () => {
    if (!isUpdatingPlanModal) setStoreForPlanModal(null);
  });

  // Fetch Dashboard Data
  const loadDashboardData = useCallback(async (activeToken: string) => {
    return Promise.all([
        api.getAdminPlatformStats(activeToken),
        api.getAdminStores(activeToken),
        api.getAdminPricing(activeToken).catch((err) => {
          console.warn('Could not load admin pricing:', err);
          return null;
        }),
        api.getAdminPendingSubscriptions(activeToken).catch((err) => {
          console.warn('Could not load pending subscriptions:', err);
          return [];
        }),
        api.getAdminPaymentGateways(activeToken).catch((err) => {
          console.warn('Could not load admin payment gateways:', err);
          return [];
        })
      ]).then(async ([statsRes, storesRes, pricingRes, pendingSubsRes, gatewaysRes]) => {
      setStats(statsRes);
      setStores(storesRes);
      if (pricingRes) {
        setPricingSettings(pricingRes);
      }
      setPendingSubscriptions(Array.isArray(pendingSubsRes) ? pendingSubsRes : []);
      setPaymentGateways(Array.isArray(gatewaysRes) ? gatewaysRes : []);
    }).catch((err: any) => {
      console.error('Failed to load admin data:', err);
      if (err.message && err.message.includes('401')) {
        handleLogout();
        appSwal.fire({
          icon: 'error',
          title: 'جلسة منتهية',
          text: 'انتهت صلاحية مفتاح الإدارة، يرجى تسجيل الدخول مجدداً.',
          confirmButtonColor: '#10B981',
          background: '#0f172a',
          color: '#f8fafc',
        });
      } else {
        appSwal.fire({
          icon: 'error',
          title: 'خطأ في جلب البيانات',
          text: err.message || 'تعذر تحميل بيانات لوحة الإدارة',
          confirmButtonColor: '#10B981',
          background: '#0f172a',
          color: '#f8fafc',
        });
      }
    }).finally(() => {
      setIsLoadingData(false);
    });
  }, []);

  // When token is set, load data
  useEffect(() => {
    if (token) {
      loadDashboardData(token);
    }
  }, [token, loadDashboardData]);

  // Handle Login
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoggingIn(true);
    setLoginError(null);

    try {
      const payload = { email: email.trim(), password };

      const res = await api.adminLogin(payload);
      setToken(res.token);
      setAdminUser({ email: res.email, name: res.name, role: res.role });

      localStorage.setItem('watsstore_admin_token', res.token);
      localStorage.setItem('watsstore_admin_user', JSON.stringify({
        email: res.email,
        name: res.name,
        role: res.role
      }));

      appSwal.fire({
        icon: 'success',
        title: 'مرحباً بك يا مدير المنصة!',
        text: 'تم تسجيل الدخول بنجاح إلى لوحة الإدارة العليا',
        timer: 1600,
        showConfirmButton: false,
        background: '#0f172a',
        color: '#f8fafc',
      });
    } catch (err: any) {
      setLoginError(err.message || 'فشل تسجيل الدخول. يرجى التحقق من المدخلات.');
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Handle Logout
  function handleLogout() {
    localStorage.removeItem('watsstore_admin_token');
    localStorage.removeItem('watsstore_admin_user');
    setToken(null);
    setAdminUser(null);
    setStats(null);
    setStores([]);
    setActiveTab('stores');
  };

  // Handle Change Password (Inside Settings Tab)
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setChangePasswordError(null);
    setChangePasswordSuccess(null);

    if (newPassword.length < 6) {
      setChangePasswordError('كلمة المرور الجديدة يجب أن لا تقل عن 6 أحرف.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setChangePasswordError('كلمة المرور الجديدة غير متطابقة مع التأكيد.');
      return;
    }

    setIsChangingPassword(true);
    try {
      const res = await api.adminChangePassword(token, {
        currentPassword,
        newPassword,
      });

      setChangePasswordSuccess(res.message || 'تم تحديث كلمة المرور بنجاح!');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');

      appSwal.fire({
        icon: 'success',
        title: 'تم تحديث كلمة المرور 🔒',
        text: res.message || 'تم تغيير كلمة مرور المسؤول العام بنجاح وحفظها في قاعدة البيانات.',
        timer: 2000,
        showConfirmButton: false,
        background: '#0f172a',
        color: '#f8fafc',
      });
    } catch (err: any) {
      setChangePasswordError(err.message || 'فشل تحديث كلمة المرور. يرجى التأكد من كلمة المرور الحالية.');
    } finally {
      setIsChangingPassword(false);
    }
  };

  // Handle Save Pricing Settings
  const handleSavePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setIsSavingPricing(true);
    setPricingSuccessMsg(null);
    setPricingErrorMsg(null);

    try {
      const res = await api.updateAdminPricing(token, pricingSettings);
      setPricingSettings(res.settings);
      setPricingSuccessMsg(res.message || 'تم تحديث أسعار المنصة والباقات بنجاح!');
      appSwal.fire({
        icon: 'success',
        title: 'تم حفظ وتحديث الأسعار! 💰',
        text: 'تم تحديث أسعار الباقات وحدود الاستخدام والبانر التسويقي بنجاح.',
        timer: 2000,
        showConfirmButton: false,
        background: '#0f172a',
        color: '#f8fafc',
      });
    } catch (err: any) {
      setPricingErrorMsg(err.message || 'فشل تحديث أسعار المنصة');
      appSwal.fire({
        icon: 'error',
        title: 'خطأ في التحديث',
        text: err.message || 'حدث خطأ أثناء حفظ الأسعار',
        confirmButtonColor: '#10B981',
        background: '#0f172a',
        color: '#f8fafc',
      });
    } finally {
      setIsSavingPricing(false);
    }
  };

  // Payment Gateways Management Handlers
  const handleGatewayToggle = (gatewayKey: string, isEnabled: boolean) => {
    setPaymentGateways(prev => prev.map(g => g.gatewayKey === gatewayKey ? { ...g, isEnabled } : g));
  };

  const handleGatewayFieldChange = (gatewayKey: string, field: 'displayName' | 'instructions', value: string) => {
    setPaymentGateways(prev => prev.map(g => g.gatewayKey === gatewayKey ? { ...g, [field]: value } : g));
  };

  const handleAddAccount = (gatewayKey: string) => {
    setPaymentGateways(prev => prev.map(g => {
      if (g.gatewayKey === gatewayKey) {
        const currentAccounts = Array.isArray(g.accounts) ? [...g.accounts] : [];
        currentAccounts.push({
          accountNumber: '',
          accountName: '',
          isActive: true
        });
        return { ...g, accounts: currentAccounts };
      }
      return g;
    }));
  };

  const handleRemoveAccount = (gatewayKey: string, index: number) => {
    setPaymentGateways(prev => prev.map(g => {
      if (g.gatewayKey === gatewayKey) {
        const currentAccounts = Array.isArray(g.accounts) ? [...g.accounts] : [];
        currentAccounts.splice(index, 1);
        return { ...g, accounts: currentAccounts };
      }
      return g;
    }));
  };

  const handleAccountChange = (gatewayKey: string, index: number, field: keyof GatewayAccountItem, value: any) => {
    setPaymentGateways(prev => prev.map(g => {
      if (g.gatewayKey === gatewayKey) {
        const currentAccounts = Array.isArray(g.accounts) ? [...g.accounts] : [];
        if (currentAccounts[index]) {
          currentAccounts[index] = { ...currentAccounts[index], [field]: value };
        }
        return { ...g, accounts: currentAccounts };
      }
      return g;
    }));
  };

  const handleSavePaymentGateways = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setIsSavingGateways(true);
    setGatewaysSuccessMsg(null);
    setGatewaysErrorMsg(null);

    try {
      const res = await api.updateAdminPaymentGateways(token, paymentGateways);
      setPaymentGateways(res.gateways);
      setGatewaysSuccessMsg(res.message || 'تم تحديث وسائل الدفع وحسابات التحويل بنجاح!');
      appSwal.fire({
        icon: 'success',
        title: 'تم تحديث وسائل الدفع بنجاح! 💳',
        text: 'تم حفظ وتطبيق التغييرات لجميع وسائل الدفع والمحافظ وحسابات التحويل.',
        timer: 2000,
        showConfirmButton: false,
        background: '#0f172a',
        color: '#f8fafc',
      });
      loadDashboardData(token);
    } catch (err: any) {
      setGatewaysErrorMsg(err.message || 'فشل تحديث وسائل الدفع');
      appSwal.fire({
        icon: 'error',
        title: 'خطأ في التحديث',
        text: err.message || 'حدث خطأ أثناء حفظ وسائل الدفع والمحافظ',
        confirmButtonColor: '#10B981',
        background: '#0f172a',
        color: '#f8fafc',
      });
    } finally {
      setIsSavingGateways(false);
    }
  };

  // Handle Approve Subscription
  const handleApproveSubscription = async (sub: SubscriptionRequestItem) => {
    if (!token) return;

    const confirm = await appSwal.fire({
      title: 'تأكيد اعتماد الترقية والتفعيل؟',
      html: `هل قمت بمراجعة ومطابقة الحوالة لمتجر <b>${sub.storeName}</b>؟<br/>سيتم تفعيل باقة <b>${sub.planType}</b> (${sub.billingCycle === 'Annual' ? 'اشتراك سنوي 365 يوم' : 'اشتراك شهري 30 يوم'}) وتصفير كوتة الذكاء الاصطناعي فوراً.`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'نعم، اعتماد وتفعيل فوري ✅',
      cancelButtonText: 'إلغاء',
      confirmButtonColor: '#10B981',
      cancelButtonColor: '#64748b',
      background: '#0f172a',
      color: '#f8fafc',
    });

    if (!confirm.isConfirmed) return;

    setIsProcessingSubId(sub.id);
    try {
      const res = await api.approveAdminSubscription(token, sub.id);
      appSwal.fire({
        icon: 'success',
        title: 'تم اعتماد الترقية بنجاح! 🎉',
        text: res.message || 'تمت ترقية المتجر وتفعيل الباقة فوراً.',
        timer: 2000,
        showConfirmButton: false,
        background: '#0f172a',
        color: '#f8fafc',
      });
      loadDashboardData(token);
    } catch (err: any) {
      appSwal.fire({
        icon: 'error',
        title: 'فشل اعتماد الترقية',
        text: err.message || 'حدث خطأ أثناء اعتماد الطلب',
        confirmButtonColor: '#10B981',
        background: '#0f172a',
        color: '#f8fafc',
      });
    } finally {
      setIsProcessingSubId(null);
    }
  };

  // Handle Reject Subscription
  const handleRejectSubscription = async (sub: SubscriptionRequestItem) => {
    if (!token) return;

    const { value: reason } = await appSwal.fire({
      title: 'رفض طلب الاشتراك',
      input: 'textarea',
      inputLabel: 'سبب الرفض (سيظهر في صفحة التاجر):',
      inputPlaceholder: 'مثال: رقم العملية غير مسجل بمحفظتنا، أو المبلغ المحول غير مطابق...',
      showCancelButton: true,
      confirmButtonText: 'تأكيد الرفض ❌',
      cancelButtonText: 'إلغاء',
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#64748b',
      background: '#0f172a',
      color: '#f8fafc',
    });

    if (reason === undefined) return;

    setIsProcessingSubId(sub.id);
    try {
      const res = await api.rejectAdminSubscription(token, sub.id, reason);
      appSwal.fire({
        icon: 'info',
        title: 'تم رفض الطلب',
        text: res.message || 'تم رفض طلب الاشتراك وتسجيل الملاحظة للتاجر.',
        timer: 2000,
        showConfirmButton: false,
        background: '#0f172a',
        color: '#f8fafc',
      });
      loadDashboardData(token);
    } catch (err: any) {
      appSwal.fire({
        icon: 'error',
        title: 'فشل الرفض',
        text: err.message || 'حدث خطأ أثناء رفض الطلب',
        confirmButtonColor: '#10B981',
        background: '#0f172a',
        color: '#f8fafc',
      });
    } finally {
      setIsProcessingSubId(null);
    }
  };

  // Forgot Password: Step 1 (Request Reset Token)
  const handleRequestResetToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingForgot(true);
    setForgotError(null);
    setForgotMessage(null);

    try {
      const res = await api.adminForgotPassword(forgotEmail.trim());
      setForgotResetToken(res.resetToken);
      setForgotStep(2);
      setForgotMessage(res.message);

      appSwal.fire({
        icon: 'info',
        title: 'تم إنشاء رمز الاستعادة بنجاح',
        html: `
          <div style="direction: rtl; text-align: right; font-size: 13px;">
            <p>رمز استعادة كلمة المرور الخاص بك هو:</p>
            <p style="font-size: 22px; font-weight: 900; color: #10B981; letter-spacing: 2px; margin: 12px 0; font-family: monospace;">${res.resetToken}</p>
            <p style="color: #94a3b8; font-size: 11px;">الرمز صالح لمدة ${res.expiresInMinutes} دقيقة. تم إدخال الرمز تلقائياً في الخطوة التالية لتسهيل الإجراء.</p>
          </div>
        `,
        confirmButtonText: 'متابعة تعيين كلمة المرور الجديدة',
        confirmButtonColor: '#10B981',
        background: '#0f172a',
        color: '#f8fafc',
      });
    } catch (err: any) {
      setForgotError(err.message || 'فشل طلب رمز استعادة كلمة المرور.');
    } finally {
      setIsSubmittingForgot(false);
    }
  };

  // Forgot Password: Step 2 (Submit New Password)
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    setForgotMessage(null);

    if (forgotNewPassword.length < 6) {
      setForgotError('كلمة المرور الجديدة يجب ألا تقل عن 6 أحرف.');
      return;
    }

    if (forgotNewPassword !== forgotConfirmPassword) {
      setForgotError('كلمة المرور الجديدة وتأكيدها غير متطابقين.');
      return;
    }

    setIsSubmittingForgot(true);
    try {
      const res = await api.adminResetPassword({
        email: forgotEmail.trim(),
        resetToken: forgotResetToken.trim(),
        newPassword: forgotNewPassword.trim(),
      });

      appSwal.fire({
        icon: 'success',
        title: 'تمت إعادة تعيين كلمة المرور بنجاح! 🎉',
        text: res.message || 'تم تحديث كلمة المرور. يمكنك الآن تسجيل الدخول مباشرة.',
        confirmButtonColor: '#10B981',
        background: '#0f172a',
        color: '#f8fafc',
      });

      setIsForgotPasswordOpen(false);
      setForgotStep(1);
      setForgotResetToken('');
      setForgotNewPassword('');
      setForgotConfirmPassword('');
      setPassword(forgotNewPassword);
    } catch (err: any) {
      setForgotError(err.message || 'فشل إعادة تعيين كلمة المرور. يرجى التحقق من صحة الرمز.');
    } finally {
      setIsSubmittingForgot(false);
    }
  };

  // Toggle Store Active Status
  const handleToggleStatus = async (store: AdminStoreSummary) => {
    if (!token) return;

    const actionText = store.isActive ? 'إيقاف هذا المتجر' : 'تفعيل هذا المتجر';
    const confirmResult = await appSwal.fire({
      title: `هل أنت متأكد من ${actionText}؟`,
      text: `متجر "${store.storeName}" (${store.slug})`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: `نعم، ${store.isActive ? 'إيقاف' : 'تفعيل'}`,
      cancelButtonText: 'إلغاء',
      confirmButtonColor: store.isActive ? '#ef4444' : '#10B981',
      cancelButtonColor: '#64748b',
      background: '#0f172a',
      color: '#f8fafc',
    });

    if (!confirmResult.isConfirmed) return;

    const storeId = store.id;
    setActionLoadingId(storeId);
    try {
      const res = await api.toggleStoreStatus(token, storeId);

      // Update local state
      setStores(prev => prev.map(s => {
        if (s.id === storeId) {
          return { ...s, isActive: res.isActive };
        }
        return s;
      }));

      // Update stats if present
      if (stats) {
        setStats({
          ...stats,
          activeStores: res.isActive ? stats.activeStores + 1 : Math.max(0, stats.activeStores - 1),
          suspendedStores: !res.isActive ? stats.suspendedStores + 1 : Math.max(0, stats.suspendedStores - 1),
        });
      }

      appSwal.fire({
        icon: 'success',
        title: 'تم التحديث بنجاح',
        text: res.message,
        timer: 1800,
        showConfirmButton: false,
        background: '#0f172a',
        color: '#f8fafc',
      });
    } catch (err: any) {
      appSwal.fire({
        icon: 'error',
        title: 'خطأ أثناء تغيير الحالة',
        text: err.message || 'فشل تحديث حالة المتجر',
        background: '#0f172a',
        color: '#f8fafc',
      });
    } finally {
      setActionLoadingId(null);
    }
  };

  // Delete Store Permanently
  const handleDeleteStore = async (store: AdminStoreSummary) => {
    if (!token) return;

    const storeName = store.storeName;
    const storeId = store.id;

    const confirmResult = await appSwal.fire({
      title: `⚠️ حذف نهائي لمتجر "${storeName}"؟`,
      html: `
        <div style="direction: rtl; text-align: right; font-size: 14px; line-height: 1.6;">
          <p style="color: #f87171; font-weight: bold; margin-bottom: 8px;">تنبيه شديد الخطورة:</p>
          <p>سيتم حذف المتجر وجميع المنتجات والأقسام والطلبات والتقييمات وأكواد الخصم التابعة له نهائياً ولا يمكن التراجع عن هذا الإجراء!</p>
        </div>
      `,
      icon: 'error',
      showCancelButton: true,
      confirmButtonText: 'نعم، احذف المتجر بالكامل 🗑️',
      cancelButtonText: 'تراجع',
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#64748b',
      background: '#0f172a',
      color: '#f8fafc',
    });

    if (!confirmResult.isConfirmed) return;

    setActionLoadingId(storeId);
    try {
      const res = await api.deleteStore(token, storeId);

      // Remove from local stores
      setStores(prev => prev.filter(s => s.id !== storeId));

      // Refresh stats
      if (stats) {
        setStats({
          ...stats,
          totalStores: Math.max(0, stats.totalStores - 1),
          activeStores: store.isActive ? Math.max(0, stats.activeStores - 1) : stats.activeStores,
          suspendedStores: !store.isActive ? Math.max(0, stats.suspendedStores - 1) : stats.suspendedStores,
        });
      }

      appSwal.fire({
        icon: 'success',
        title: 'تم حذف المتجر نهائياً',
        text: res.message || 'تمت إزالة المتجر وجميع بياناته بنجاح',
        background: '#0f172a',
        color: '#f8fafc',
      });
    } catch (err: any) {
      appSwal.fire({
        icon: 'error',
        title: 'فشل حذف المتجر',
        text: err.message || 'حدث خطأ أثناء محاولة حذف المتجر',
        background: '#0f172a',
        color: '#f8fafc',
      });
    } finally {
      setActionLoadingId(null);
    }
  };

  // Dedicated React Modal for Store Plan Modification
  const handleUpdateStorePlan = (store: AdminStoreSummary) => {
    setStoreForPlanModal(store);
    const validPlan = (['Free', 'Pro', 'VIP'].includes(store.planType) ? store.planType : 'Free') as 'Free' | 'Pro' | 'VIP';
    setModalSelectedPlan(validPlan);
    setModalDurationDays(30);
  };

  const handleConfirmPlanUpdate = async () => {
    if (!token || !storeForPlanModal) return;

    const storeId = storeForPlanModal.id;
    setIsUpdatingPlanModal(true);
    setActionLoadingId(storeId);

    try {
      const res = await api.adminUpdateStorePlan(
        token,
        storeId,
        modalSelectedPlan,
        modalSelectedPlan === 'Free' ? undefined : modalDurationDays
      );

      setStores(prev => prev.map(s => {
        if (s.id === storeId) {
          return {
            ...s,
            planType: res.planType,
            isTrialExpired: res.isTrialExpired,
            remainingTrialDays: res.remainingTrialDays,
            trialEndsAt: res.trialEndsAt,
          };
        }
        return s;
      }));

      appSwal.fire({
        icon: 'success',
        title: 'تم تحديث الباقة بنجاح 🎉',
        text: res.message,
        timer: 2000,
        showConfirmButton: false,
        background: '#0f172a',
        color: '#f8fafc',
      });

      setStoreForPlanModal(null);
    } catch (err: any) {
      appSwal.fire({
        icon: 'error',
        title: 'خطأ أثناء تحديث الباقة',
        text: err.message || 'فشل تحديث باقة المتجر',
        background: '#0f172a',
        color: '#f8fafc',
      });
    } finally {
      setIsUpdatingPlanModal(false);
      setActionLoadingId(null);
    }
  };

  // Direct 1-Click Plan Change from Table Dropdown
  const handleDirectPlanChange = async (store: AdminStoreSummary, newPlan: string) => {
    if (!token || store.planType === newPlan) return;

    const storeId = store.id;
    setActionLoadingId(storeId);
    try {
      const res = await api.adminUpdateStorePlan(token, storeId, newPlan);
      setStores(prev => prev.map(s => {
        if (s.id === storeId) {
          return {
            ...s,
            planType: res.planType,
            isTrialExpired: res.isTrialExpired,
            remainingTrialDays: res.remainingTrialDays,
            trialEndsAt: res.trialEndsAt,
          };
        }
        return s;
      }));

      const toast = appSwal.mixin({
        toast: true,
        position: 'top-end',
        showConfirmButton: false,
        timer: 2000,
        background: '#0f172a',
        color: '#f8fafc',
      });
      toast.fire({
        icon: 'success',
        title: `تم تغيير باقة "${store.storeName}" إلى ${res.planType} بنجاح 🎉`,
      });
    } catch (err: any) {
      appSwal.fire({
        icon: 'error',
        title: 'خطأ أثناء تغيير الباقة',
        text: err.message || 'فشل تحديث باقة المتجر',
        background: '#0f172a',
        color: '#f8fafc',
      });
    } finally {
      setActionLoadingId(null);
    }
  };

  // Extend Store Trial
  const handleExtendTrial = async (store: AdminStoreSummary) => {
    if (!token) return;

    const confirmResult = await appSwal.fire({
      title: `تمديد الفترة التجريبية لمتجر "${store.storeName}"؟`,
      text: 'سيتم إضافة 14 يوماً إضافية للتجربة المجانية وفتح كافة صلاحيات استقبال الطلبات للمتجر فوراً.',
      icon: 'info',
      showCancelButton: true,
      confirmButtonText: 'نعم، تمديد 14 يوماً ⏳',
      cancelButtonText: 'إلغاء',
      confirmButtonColor: '#10B981',
      cancelButtonColor: '#64748b',
      background: '#0f172a',
      color: '#f8fafc',
    });

    if (!confirmResult.isConfirmed) return;

    const storeId = store.id;
    setActionLoadingId(storeId);
    try {
      const res = await api.adminExtendTrial(token, storeId, 14);
      setStores(prev => prev.map(s => {
        if (s.id === storeId) {
          return {
            ...s,
            isTrialExpired: res.isTrialExpired,
            remainingTrialDays: res.remainingTrialDays,
            trialEndsAt: res.trialEndsAt,
          };
        }
        return s;
      }));

      appSwal.fire({
        icon: 'success',
        title: 'تم تمديد التجربة بنجاح ⏳',
        text: res.message,
        timer: 2000,
        showConfirmButton: false,
        background: '#0f172a',
        color: '#f8fafc',
      });
    } catch (err: any) {
      appSwal.fire({
        icon: 'error',
        title: 'خطأ أثناء تمديد التجربة',
        text: err.message || 'فشل تمديد التجربة',
        background: '#0f172a',
        color: '#f8fafc',
      });
    } finally {
      setActionLoadingId(null);
    }
  };

  // Filtered Stores List
  const filteredStores = stores.filter(store => {
    const name = (store.storeName || '').toLowerCase();
    const owner = (store.ownerName || '').toLowerCase();
    const sEmail = (store.email || '').toLowerCase();
    const phone = (store.whatsAppNumber || '');
    const slug = (store.slug || '').toLowerCase();
    const city = (store.city || '').toLowerCase();
    const q = searchQuery.toLowerCase().trim();

    const matchesSearch = !q || name.includes(q) || owner.includes(q) || sEmail.includes(q) || phone.includes(q) || slug.includes(q) || city.includes(q);

    if (statusFilter === 'active') return matchesSearch && store.isActive;
    if (statusFilter === 'suspended') return matchesSearch && !store.isActive;
    if (statusFilter === 'free') return matchesSearch && (store.planType === 'Free' || !store.planType);
    if (statusFilter === 'pro') return matchesSearch && store.planType === 'Pro';
    if (statusFilter === 'vip') return matchesSearch && store.planType === 'VIP';
    return matchesSearch;
  });

  const adminCtx = { t, language, dir, storedToken, tokenOverride, setToken, token, storedAdminUser, adminUserOverride, setAdminUser, adminUser, isInitializing, activeTab, setActiveTab, pendingSubscriptions, setPendingSubscriptions, isProcessingSubId, setIsProcessingSubId, pricingSettings, setPricingSettings, isSavingPricing, setIsSavingPricing, pricingSuccessMsg, setPricingSuccessMsg, pricingErrorMsg, setPricingErrorMsg, paymentGateways, setPaymentGateways, isSavingGateways, setIsSavingGateways, gatewaysSuccessMsg, setGatewaysSuccessMsg, gatewaysErrorMsg, setGatewaysErrorMsg, safePendingSubscriptions, safePaymentGateways, email, setEmail, password, setPassword, isLoggingIn, setIsLoggingIn, loginError, setLoginError, isForgotPasswordOpen, setIsForgotPasswordOpen, forgotEmail, setForgotEmail, forgotResetToken, setForgotResetToken, forgotNewPassword, setForgotNewPassword, forgotConfirmPassword, setForgotConfirmPassword, forgotStep, setForgotStep, isSubmittingForgot, setIsSubmittingForgot, forgotMessage, setForgotMessage, forgotError, setForgotError, currentPassword, setCurrentPassword, newPassword, setNewPassword, confirmPassword, setConfirmPassword, isChangingPassword, setIsChangingPassword, changePasswordSuccess, setChangePasswordSuccess, changePasswordError, setChangePasswordError, stats, setStats, stores, setStores, isLoadingData, setIsLoadingData, searchQuery, setSearchQuery, statusFilter, setStatusFilter, actionLoadingId, setActionLoadingId, storeForPlanModal, setStoreForPlanModal, modalSelectedPlan, setModalSelectedPlan, modalDurationDays, setModalDurationDays, isUpdatingPlanModal, setIsUpdatingPlanModal, planDialogRef, loadDashboardData, handleLogin, handleLogout, handleChangePassword, handleSavePricing, handleGatewayToggle, handleGatewayFieldChange, handleAddAccount, handleRemoveAccount, handleAccountChange, handleSavePaymentGateways, handleApproveSubscription, handleRejectSubscription, handleRequestResetToken, handleResetPassword, handleToggleStatus, handleDeleteStore, handleUpdateStorePlan, handleConfirmPlanUpdate, handleDirectPlanChange, handleExtendTrial, filteredStores };

  if (isInitializing) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-12 h-12 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin" />
          <p className="text-slate-400 text-sm">جاري تهيئة لوحة التحكم العليا...</p>
        </div>
      </div>
    );
  }

  // 1. Security Gate: Login Screen
  if (!token) {
    return (
      <AdminContext.Provider value={adminCtx}>
        <AdminLogin />
      </AdminContext.Provider>
    );
  }

  // 2. Main Super Admin Dashboard
  return (
    <AdminContext.Provider value={adminCtx}>
    <div dir={dir} className="ws-admin-shell min-h-screen pb-16">
      {/* Top Navigation Bar */}
      <header className="sticky top-0 z-40 bg-slate-900/80 backdrop-blur-md border-b border-slate-800 px-4 sm:px-8 py-3.5 flex flex-wrap gap-3 items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-slate-950 flex items-center justify-center font-black shadow-md shadow-emerald-500/20">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-black text-white">لوحة الإدارة المركزية</h1>
              <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                Super Admin
              </span>
            </div>
            <p className="text-xs text-slate-400 flex items-center gap-1">
              <span>WatsStore SaaS</span>
              <span>•</span>
              <span className="text-slate-500">Masar Tech Engine</span>
            </p>
          </div>
        </div>

        {/* Center Navigation Tabs */}
        <div className="hidden 2xl:flex items-center gap-1.5 bg-slate-950/80 border border-slate-800 p-1 rounded-xl">
          <button
            data-admin-tab="stores" onClick={() => setActiveTab('stores')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
              activeTab === 'stores'
                ? 'bg-emerald-500 text-slate-950 font-black shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <StoreIcon className="w-3.5 h-3.5" />
            <span>المتاجر والإحصائيات</span>
          </button>
          <button
            data-admin-tab="subscriptions" onClick={() => setActiveTab('subscriptions')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 relative ${
              activeTab === 'subscriptions'
                ? 'bg-emerald-500 text-slate-950 font-black shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <CreditCard className="w-3.5 h-3.5" />
            <span>طلبات الاشتراك</span>
            {safePendingSubscriptions.length > 0 && (
              <span className="w-4 h-4 rounded-full bg-amber-500 text-slate-950 text-[10px] font-black flex items-center justify-center animate-pulse">
                {safePendingSubscriptions.length}
              </span>
            )}
          </button>
          <button
            data-admin-tab="pricing" onClick={() => setActiveTab('pricing')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
              activeTab === 'pricing'
                ? 'bg-emerald-500 text-slate-950 font-black shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <DollarSign className="w-3.5 h-3.5" />
            <span>إدارة الأسعار والباقات</span>
          </button>
          <button
            data-admin-tab="gateways" onClick={() => setActiveTab('gateways')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
              activeTab === 'gateways'
                ? 'bg-emerald-500 text-slate-950 font-black shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>وسائل الدفع والمحافظ</span>
          </button>
          <button
            data-admin-tab="settings" onClick={() => setActiveTab('settings')}
            className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all flex items-center gap-1.5 ${
              activeTab === 'settings'
                ? 'bg-emerald-500 text-slate-950 font-black shadow-sm'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Key className="w-3.5 h-3.5" />
            <span>إعدادات الحساب</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {/* Theme & 7-Language Bar */}
          <ThemeLanguageBar variant="admin" className="flex-wrap" />

          {/* Live Status indicator */}
          <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-slate-950/80 border border-slate-800 rounded-full text-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-slate-300 text-[11px]">MonsterASP API Live</span>
          </div>

          {/* Refresh Button */}
          <button
            onClick={() => token && loadDashboardData(token)}
            disabled={isLoadingData}
            className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-xl border border-slate-700 transition-all disabled:opacity-50"
            title="تحديث البيانات"
          >
            <RefreshCw className={`w-4 h-4 ${isLoadingData ? 'animate-spin text-emerald-400' : ''}`} />
          </button>

          {/* Logout Button */}
          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30 rounded-xl text-xs font-bold transition-all"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>خروج</span>
          </button>
        </div>
      </header>

      {/* Mobile Tab Switcher */}
      <div className="2xl:hidden px-4 pt-4 min-w-0">
        <div className="flex overflow-x-auto gap-1 bg-slate-900 border border-slate-800 p-1 rounded-xl">
          <button
            data-admin-tab="stores" onClick={() => setActiveTab('stores')}
            className={`px-3 py-2 shrink-0 text-[11px] font-bold rounded-lg transition-all flex items-center justify-center gap-1 ${
              activeTab === 'stores'
                ? 'bg-emerald-500 text-slate-950 font-black'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <StoreIcon className="w-3 h-3" />
            <span>المتاجر</span>
          </button>
          <button
            data-admin-tab="subscriptions" onClick={() => setActiveTab('subscriptions')}
            className={`px-3 py-2 shrink-0 text-[11px] font-bold rounded-lg transition-all flex items-center justify-center gap-1 relative ${
              activeTab === 'subscriptions'
                ? 'bg-emerald-500 text-slate-950 font-black'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <CreditCard className="w-3 h-3" />
            <span>الاشتراك</span>
            {safePendingSubscriptions.length > 0 && (
              <span className="w-3 h-3 rounded-full bg-amber-500 text-slate-950 text-[8px] font-black flex items-center justify-center">
                {safePendingSubscriptions.length}
              </span>
            )}
          </button>
          <button
            data-admin-tab="pricing" onClick={() => setActiveTab('pricing')}
            className={`px-3 py-2 shrink-0 text-[11px] font-bold rounded-lg transition-all flex items-center justify-center gap-1 ${
              activeTab === 'pricing'
                ? 'bg-emerald-500 text-slate-950 font-black'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <DollarSign className="w-3 h-3" />
            <span>الأسعار</span>
          </button>
          <button
            data-admin-tab="gateways" onClick={() => setActiveTab('gateways')}
            className={`px-3 py-2 shrink-0 text-[11px] font-bold rounded-lg transition-all flex items-center justify-center gap-1 ${
              activeTab === 'gateways'
                ? 'bg-emerald-500 text-slate-950 font-black'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Wallet className="w-3 h-3" />
            <span>المحافظ</span>
          </button>
          <button
            data-admin-tab="settings" onClick={() => setActiveTab('settings')}
            className={`px-3 py-2 shrink-0 text-[11px] font-bold rounded-lg transition-all flex items-center justify-center gap-1 ${
              activeTab === 'settings'
                ? 'bg-emerald-500 text-slate-950 font-black'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Key className="w-3 h-3" />
            <span>الحساب</span>
          </button>
        </div>
      </div>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-4 sm:px-8 pt-8 space-y-8">
        {activeTab === 'settings' ? (
          <AdminSettingsTab />
        ) : activeTab === 'subscriptions' ? (
          <AdminSubscriptionsTab />
        ) : activeTab === 'pricing' ? (
          <AdminPricingTab />
        ) : activeTab === 'gateways' ? (
          <AdminGatewaysTab />
        ) : (
          <AdminStoresTab />
        )}

      <AdminPlanModal />
      </main>
    </div>
    </AdminContext.Provider>
  );
}
