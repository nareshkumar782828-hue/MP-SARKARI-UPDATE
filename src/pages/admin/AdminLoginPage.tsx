import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Laptop,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  Settings,
  Shield,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PORTAL_THUMBNAILS } from '../../data/seedData';
import { setRobotsMeta } from '../../utils/seo';

const REMEMBERED_EMAIL_KEY = 'mp_sarkari_admin_email';

function MpMapCrestLogo() {
  return (
    <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-[#1d4ed8] to-[#0b1f3b] border-2 border-amber-400 shadow-md flex items-center justify-center shrink-0">
      <svg viewBox="0 0 48 48" className="w-8 h-8" fill="none" aria-hidden="true">
        {/* Stylized Madhya Pradesh State Silhouette + Civic Shield */}
        <path
          d="M11 21L16 14L22 15L26 11L32 14L38 18L36 25L40 28L34 33L27 32L21 36L14 33L9 28L11 21Z"
          fill="#FBBF24"
          fillOpacity="0.22"
          stroke="#FBBF24"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path
          d="M24 14L31 17V23.5C31 28 28 31.8 24 33.5C20 31.8 17 28 17 23.5V17L24 14Z"
          fill="#0B1F3B"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M21.2 23.5L23.2 25.5L27 21.5"
          stroke="#FBBF24"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

const ADMIN_FEATURES = [
  {
    icon: Shield,
    title: 'सभी पोस्ट प्रबंधित करें',
    subtitle: 'सरकारी नौकरी, योजना, रिजल्ट व आदेश एक क्लिक में अपडेट या संपादित करें।',
  },
  {
    icon: Lock,
    title: 'नई पोस्ट जोड़ें',
    subtitle: 'सत्यापित आधिकारिक लिंक, पात्रता व PDF के साथ नई सूचना तुरंत प्रकाशित करें।',
  },
  {
    icon: Laptop,
    title: 'वेबसाइट एनालिटिक्स देखें',
    subtitle: 'पाठक व्यूज, ट्रेंडिंग अपडेट और 7-दिन की पोर्टल गतिविधि लाइव देखें।',
  },
  {
    icon: Settings,
    title: 'वेबसाइट सेटिंग प्रबंधित करें',
    subtitle: 'श्रेणियाँ, आधिकारिक स्रोत, नोटिफिकेशन अलर्ट व सोशल चैनल नियंत्रित करें।',
  },
];

export function AdminLoginPage() {
  const {
    user,
    isAdmin,
    loading,
    authError,
    sessionInvalidatedReason,
    getSetupStatus,
    setupInitialCredentials,
    signInWithGoogle,
    signInWithEmail,
    sendResetPassword,
    verifyResetToken,
    completeResetPassword,
    verifyFirebaseOobCode,
    completeFirebaseOobReset,
    sendVerification,
    refreshAuth,
    forceClearAuthState,
    verifySessionFreshness,
    logout,
    clearAuthError,
    clearSessionInvalidatedReason,
  } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const urlResetToken = searchParams.get('resetToken')?.trim() || '';
  const urlOobMode = searchParams.get('mode')?.trim() || '';
  const urlOobCode = searchParams.get('oobCode')?.trim() || '';
  const urlPasswordUpdated = searchParams.get('passwordUpdated') === '1';

  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem(REMEMBERED_EMAIL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [mode, setMode] = useState<'login' | 'initial-setup' | 'reset' | 'confirm-reset'>(() =>
    urlResetToken || (urlOobMode === 'resetPassword' && urlOobCode) ? 'confirm-reset' : 'login'
  );
  const [needsInitialSetup, setNeedsInitialSetup] = useState(false);
  const [setupOwnerEmailMasked, setSetupOwnerEmailMasked] = useState('');
  const [setupUsername, setSetupUsername] = useState('owner');
  const [setupDisplayName, setSetupDisplayName] = useState('Owner Admin');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirmPassword, setSetupConfirmPassword] = useState('');
  const [showSetupPassword, setShowSetupPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [illustrationErr, setIllustrationErr] = useState(false);

  // In-app Reset Password confirmation states
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [validatingReset, setValidatingReset] = useState(false);
  const [resetTokenValid, setResetTokenValid] = useState(false);
  const [resetAccountLabel, setResetAccountLabel] = useState('');

  const [sessionCheckComplete, setSessionCheckComplete] = useState(false);

  useEffect(() => {
    document.title = 'Admin Login – MP SARKARI UPDATE';
    setRobotsMeta('noindex, nofollow, noarchive');
    return () => {
      setRobotsMeta('index, follow');
    };
  }, []);

  // Forced session invalidation check on login page load & password update arrival
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (urlPasswordUpdated || mode === 'confirm-reset') {
          await forceClearAuthState(
            urlPasswordUpdated
              ? 'पासवर्ड अपडेट होने के कारण पुराना सेशन साफ़ कर दिया गया है। कृपया नए पासवर्ड से लॉगिन करें।'
              : undefined
          );
          return;
        }
        await verifySessionFreshness();
      } finally {
        if (!cancelled) {
          setSessionCheckComplete(true);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [urlPasswordUpdated, mode, forceClearAuthState, verifySessionFreshness]);

  // Redirect authenticated admin ONLY after forced session invalidation check passes
  useEffect(() => {
    if (
      sessionCheckComplete &&
      !loading &&
      isAdmin &&
      mode !== 'confirm-reset' &&
      !urlPasswordUpdated &&
      !sessionInvalidatedReason
    ) {
      navigate('/admin', { replace: true });
    }
  }, [
    sessionCheckComplete,
    loading,
    isAdmin,
    mode,
    urlPasswordUpdated,
    sessionInvalidatedReason,
    navigate,
  ]);

  // Check if initial Admin ID & Password setup is available (first-time setup when unclaimed)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const status = await getSetupStatus();
        if (cancelled) return;
        setNeedsInitialSetup(Boolean(status.needsInitialSetup));
        setSetupOwnerEmailMasked(status.ownerEmailMasked || '');
        if (status.ownerUsername) {
          setSetupUsername(status.ownerUsername);
        }
      } catch {
        // ignore setup status probe errors
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getSetupStatus]);

  // Verify single-use password reset link when opened in-app
  useEffect(() => {
    const hasCustomToken = Boolean(urlResetToken);
    const hasFirebaseOob = urlOobMode === 'resetPassword' && Boolean(urlOobCode);

    if (!hasCustomToken && !hasFirebaseOob) return;

    let cancelled = false;
    setMode('confirm-reset');
    setValidatingReset(true);
    setResetTokenValid(false);
    setErrorMsg(null);
    setInfoMsg(null);
    clearAuthError();

    (async () => {
      try {
        if (hasCustomToken) {
          const res = await verifyResetToken(urlResetToken);
          if (cancelled) return;
          if (res.valid) {
            setResetTokenValid(true);
            setResetAccountLabel(res.emailMasked || res.displayName || 'Authorized Admin');
          } else {
            setResetTokenValid(false);
            setErrorMsg(
              res.message ||
                'यह पासवर्ड रीसेट लिंक समाप्त या पहले ही उपयोग किया जा चुका है (Expired or Already Used)।'
            );
          }
        } else if (hasFirebaseOob) {
          const verifiedEmail = await verifyFirebaseOobCode(urlOobCode);
          if (cancelled) return;
          setResetTokenValid(true);
          setResetAccountLabel(verifiedEmail);
        }
      } catch (err) {
        if (cancelled) return;
        setResetTokenValid(false);
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('expired-action-code') || msg.includes('invalid-action-code')) {
          setErrorMsg(
            'यह पासवर्ड रीसेट लिंक समाप्त या पहले ही उपयोग किया जा चुका है (Expired or Already Used)। कृपया नया लिंक अनुरोध करें।'
          );
        } else {
          setErrorMsg(msg);
        }
      } finally {
        if (!cancelled) {
          setValidatingReset(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [urlResetToken, urlOobMode, urlOobCode]);

  const mapFirebaseAuthError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('auth/operation-not-allowed')) {
      return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method → Email/Password). Enable it in Firebase Console or use Google Sign-In below.';
    }
    if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
      return 'अमान्य ईमेल या पासवर्ड। कृपया विवरण जांचें या Forgot Password का उपयोग करें।';
    }
    if (msg.includes('auth/user-not-found')) {
      return 'इस ईमेल पते के लिए कोई अधिकृत एडमिन खाता नहीं मिला।';
    }
    if (msg.includes('auth/too-many-requests')) {
      return 'अधिक प्रयासों के कारण लॉगिन अस्थायी रूप से रोका गया है। कृपया थोड़ी देर बाद प्रयास करें।';
    }
    if (msg.includes('auth/popup-closed-by-user')) {
      return 'Sign-in popup पूरा होने से पहले बंद कर दिया गया।';
    }
    return msg;
  };

  const persistRememberedEmail = (addr: string) => {
    try {
      if (rememberMe && addr.trim()) {
        localStorage.setItem(REMEMBERED_EMAIL_KEY, addr.trim());
      } else {
        localStorage.removeItem(REMEMBERED_EMAIL_KEY);
      }
    } catch {
      // ignore storage errors
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    clearAuthError();
    clearSessionInvalidatedReason();
    setGoogleSubmitting(true);
    try {
      // Ensure any previous authentication state is cleared before permitting a new Google session
      await forceClearAuthState();
      await signInWithGoogle(rememberMe);
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    clearAuthError();
    setSubmitting(true);
    try {
      if (mode === 'login') {
        clearSessionInvalidatedReason();
        // Forced pre-login invalidation check: clear any previous cookie, memory token, or Firebase user before new login
        await forceClearAuthState();
        persistRememberedEmail(email);
        await signInWithEmail(email, password, rememberMe);
      } else if (mode === 'initial-setup') {
        if (setupUsername.trim().length < 3) {
          throw new Error('Admin ID कम से कम 3 अक्षरों की होनी चाहिए (उदा. owner या admin1)।');
        }
        if (setupPassword.length < 8) {
          throw new Error('Password कम से कम 8 अक्षरों का होना चाहिए।');
        }
        if (setupPassword !== setupConfirmPassword) {
          throw new Error('Password और Confirm Password मेल नहीं खा रहे हैं।');
        }
        clearSessionInvalidatedReason();
        await forceClearAuthState();
        persistRememberedEmail(setupUsername.trim());
        const msg = await setupInitialCredentials({
          username: setupUsername.trim(),
          displayName: setupDisplayName.trim(),
          password: setupPassword,
          confirmPassword: setupConfirmPassword,
          rememberMe,
        });
        setInfoMsg(msg);
        setNeedsInitialSetup(false);
      } else if (mode === 'reset') {
        const msg = await sendResetPassword(email);
        setInfoMsg(msg);
        setMode('login');
      } else if (mode === 'confirm-reset') {
        if (newPassword.length < 8) {
          throw new Error('नया पासवर्ड कम से कम 8 अक्षरों का होना चाहिए।');
        }
        if (newPassword !== confirmPassword) {
          throw new Error('New Password और Confirm Password मेल नहीं खा रहे हैं।');
        }

        let successMessage =
          'आपका नया पासवर्ड सुरक्षित रूप से सेव हो गया है और पुराना सेशन साफ़ कर दिया गया है। अब आप नए पासवर्ड से लॉगिन कर सकते हैं।';
        if (urlResetToken) {
          successMessage = await completeResetPassword(urlResetToken, newPassword, confirmPassword);
        } else if (urlOobMode === 'resetPassword' && urlOobCode) {
          await completeFirebaseOobReset(urlOobCode, newPassword);
        } else {
          throw new Error('पासवर्ड रीसेट टोकन उपलब्ध नहीं है।');
        }

        setNewPassword('');
        setConfirmPassword('');
        setPassword('');
        setResetTokenValid(false);
        setInfoMsg(successMessage);
        setMode('login');
        navigate('/admin/login?passwordUpdated=1', { replace: true });
      }
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendVerification = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      await sendVerification();
      setInfoMsg('Verification email sent! Please click the link in your inbox, then click "Refresh Status".');
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRefreshVerification = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await refreshAuth();
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const activeError = errorMsg || authError;

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#071529] via-[#0b1f3b] to-[#163a70] text-slate-900 flex flex-col">
      {/* 1. Branding & Header */}
      <header className="border-b border-white/15 bg-[#08172e]/90 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3.5 group">
            <MpMapCrestLogo />
            <div>
              <span className="block text-lg sm:text-xl font-extrabold tracking-tight text-white group-hover:text-amber-300 transition-colors">
                MP SARKARI UPDATE
              </span>
              <span className="block text-xs sm:text-sm font-medium text-amber-300">
                Sarkari Naukri • Result • Yojana • Latest Update
              </span>
            </div>
          </Link>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 border border-white/20 text-xs sm:text-sm font-semibold text-white transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4 text-amber-300" />
            <span>Back to Homepage</span>
          </Link>
        </div>
      </header>

      {/* 2. Two-Column Login Layout */}
      <main className="flex-1 flex items-center py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Section – Admin Panel Information */}
          <section className="lg:col-span-6 text-white space-y-6 order-2 lg:order-1">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-2 text-xs font-bold tracking-wider uppercase text-amber-300">
                <ShieldCheck className="w-4 h-4" />
                <span>Authorized Administration Portal</span>
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                Admin Login
              </h1>
              <p className="text-base sm:text-lg text-blue-100 leading-relaxed">
                एमपी सरकारी अपडेट पोर्टल के एडमिन पैनल में लॉगिन करें।
              </p>
            </div>

            {/* 4 Capabilities List */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {ADMIN_FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div
                    key={feat.title}
                    className="p-3.5 rounded-xl bg-white/10 border border-white/15 backdrop-blur-sm flex items-start gap-3"
                  >
                    <div className="w-9 h-9 rounded-lg bg-amber-400 text-[#0b1f3b] flex items-center justify-center shrink-0 shadow-sm">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm font-bold text-white leading-snug">{feat.title}</h2>
                      <p className="text-xs text-blue-100/90 mt-0.5 leading-relaxed">
                        {feat.subtitle}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Admin Dashboard Illustration */}
            <div className="rounded-2xl overflow-hidden border border-white/20 bg-[#0b1f3b]/80 shadow-2xl">
              {!illustrationErr ? (
                <img
                  src={PORTAL_THUMBNAILS.adminLoginIllustration}
                  alt="MP SARKARI UPDATE Admin Dashboard Illustration"
                  referrerPolicy="no-referrer"
                  onError={() => setIllustrationErr(true)}
                  className="w-full aspect-[4/3] max-h-[260px] object-cover"
                />
              ) : (
                <div className="w-full h-48 bg-gradient-to-br from-[#1d4ed8]/30 to-[#0b1f3b] flex flex-col items-center justify-center p-6 text-center">
                  <Laptop className="w-10 h-10 text-amber-300 mb-2" />
                  <p className="text-sm font-bold text-white">
                    MP SARKARI UPDATE Admin Control Center
                  </p>
                  <p className="text-xs text-blue-200 mt-1">
                    Posts · Analytics · Government Notification Center · Settings
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* Right Section – Login Card */}
          <section className="lg:col-span-6 order-1 lg:order-2">
            <div className="max-w-md w-full mx-auto bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 sm:p-8">
              {/* Card Header with Security Shield Icon */}
              <div className="flex items-center gap-3.5 pb-5 border-b border-slate-200">
                <div className="w-12 h-12 rounded-xl bg-[#0b1f3b] text-amber-300 ring-4 ring-amber-400/25 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-xl font-extrabold text-[#0b1f3b]">
                    {mode === 'login'
                      ? 'Admin ID & Password Login'
                      : mode === 'initial-setup'
                      ? 'Set Initial ID & Password'
                      : mode === 'reset'
                      ? 'Password Reset'
                      : 'Set New Password'}
                  </h2>
                  <p className="text-xs font-semibold text-blue-700">
                    MP Sarkari Update Portal
                  </p>
                </div>
              </div>

              {/* Switch between ID/Password Login & First-Time Initial Setup (shown only until claimed) */}
              {needsInitialSetup && (mode === 'login' || mode === 'initial-setup') && (
                <div className="mt-5 grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 border border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setErrorMsg(null);
                      clearAuthError();
                    }}
                    className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      mode === 'login'
                        ? 'bg-[#0b1f3b] text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    Admin Login
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('initial-setup');
                      setErrorMsg(null);
                      clearAuthError();
                    }}
                    className={`py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      mode === 'initial-setup'
                        ? 'bg-[#1d4ed8] text-white shadow-xs'
                        : 'text-blue-900 bg-blue-50 hover:bg-blue-100'
                    }`}
                  >
                    + First-Time ID Setup
                  </button>
                </div>
              )}

              {/* Unverified / Unauthorized Signed-in User Notice */}
              {user && !isAdmin && !loading && (
                <div className="mt-5 p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
                  {!user.emailVerified ? (
                    <>
                      <p className="text-sm font-semibold text-amber-900">
                        Email Verification Required
                      </p>
                      <p className="text-xs text-amber-800 leading-relaxed">
                        Signed in as <span className="font-mono">{user.email}</span>, but your
                        email is not verified yet. Verify your email to unlock admin access.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={handleSendVerification}
                          className="px-3.5 py-2 text-xs font-semibold text-white bg-[#1d4ed8] rounded-lg hover:bg-blue-800 cursor-pointer disabled:opacity-60"
                        >
                          Send Verification Email
                        </button>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={handleRefreshVerification}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Refresh Status</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void logout()}
                          className="px-3 py-2 text-xs font-medium text-slate-700 hover:underline cursor-pointer"
                        >
                          Sign Out
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="text-sm font-semibold text-amber-900">Access Denied – Unauthorized Account</p>
                      <p className="text-xs text-amber-800 leading-relaxed">
                        Signed in as <span className="font-mono">{user.email}</span>, which is not
                        authorized as an administrator.
                      </p>
                      <button
                        type="button"
                        onClick={() => void logout()}
                        className="px-4 py-2 text-xs font-semibold text-white bg-[#0b1f3b] rounded-lg hover:bg-slate-800 cursor-pointer"
                      >
                        Sign Out &amp; Switch Account
                      </button>
                    </>
                  )}
                </div>
              )}

              {sessionInvalidatedReason && (
                <div className="mt-5 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex items-start gap-2">
                  <Shield className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                  <span>{sessionInvalidatedReason}</span>
                </div>
              )}

              {activeError && (
                <div className="mt-5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{activeError}</span>
                </div>
              )}

              {infoMsg && (
                <div className="mt-5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{infoMsg}</span>
                </div>
              )}

              <div className="mt-6 space-y-5">
                {mode === 'confirm-reset' ? (
                  <form onSubmit={handleEmailSubmit} className="space-y-4">
                    {validatingReset ? (
                      <div className="py-8 flex flex-col items-center justify-center gap-2 text-slate-600">
                        <Loader2 className="w-6 h-6 animate-spin text-[#1d4ed8]" />
                        <p className="text-xs font-semibold">
                          पासवर्ड रीसेट लिंक की जांच हो रही है...
                        </p>
                      </div>
                    ) : resetTokenValid ? (
                      <>
                        <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-[#0b1f3b]">
                          खाता सत्यापित: <span className="font-bold">{resetAccountLabel}</span>
                        </div>

                        <div>
                          <label
                            htmlFor="reset-new-password"
                            className="block text-xs font-bold text-slate-700 mb-1.5"
                          >
                            New Password
                          </label>
                          <div className="relative">
                            <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              id="reset-new-password"
                              type={showNewPassword ? 'text' : 'password'}
                              required
                              minLength={8}
                              autoComplete="new-password"
                              value={newPassword}
                              onChange={(e) => setNewPassword(e.target.value)}
                              placeholder="कम से कम 8 अक्षर का नया पासवर्ड"
                              className="w-full pl-10 pr-11 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1d4ed8] focus:border-[#1d4ed8] transition-colors"
                            />
                            <button
                              type="button"
                              onClick={() => setShowNewPassword((prev) => !prev)}
                              aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-[#0b1f3b] cursor-pointer"
                            >
                              {showNewPassword ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        <div>
                          <label
                            htmlFor="reset-confirm-password"
                            className="block text-xs font-bold text-slate-700 mb-1.5"
                          >
                            Confirm Password
                          </label>
                          <div className="relative">
                            <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                            <input
                              id="reset-confirm-password"
                              type={showConfirmPassword ? 'text' : 'password'}
                              required
                              minLength={8}
                              autoComplete="new-password"
                              value={confirmPassword}
                              onChange={(e) => setConfirmPassword(e.target.value)}
                              placeholder="नया पासवर्ड दोबारा दर्ज करें"
                              className="w-full pl-10 pr-11 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1d4ed8] focus:border-[#1d4ed8] transition-colors"
                            />
                            <button
                              type="button"
                              onClick={() => setShowConfirmPassword((prev) => !prev)}
                              aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-[#0b1f3b] cursor-pointer"
                            >
                              {showConfirmPassword ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>

                        <button
                          type="submit"
                          disabled={submitting}
                          className="w-full py-3 px-4 text-sm font-bold text-white bg-gradient-to-r from-[#0b1f3b] to-[#1d4ed8] hover:from-[#102a52] hover:to-[#1e40af] rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-65"
                        >
                          {submitting ? (
                            <>
                              <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
                              <span>पासवर्ड सेव हो रहा है...</span>
                            </>
                          ) : (
                            <>
                              <ShieldCheck className="w-4 h-4 text-amber-300" />
                              <span>Save New Password</span>
                            </>
                          )}
                        </button>
                      </>
                    ) : (
                      <div className="space-y-3 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setMode('reset');
                            setErrorMsg(null);
                            navigate('/admin/login', { replace: true });
                          }}
                          className="w-full py-3 px-4 text-sm font-bold text-white bg-gradient-to-r from-[#0b1f3b] to-[#1d4ed8] hover:from-[#102a52] hover:to-[#1e40af] rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                        >
                          Request New Password Reset Link
                        </button>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setErrorMsg(null);
                        setInfoMsg(null);
                        navigate('/admin/login', { replace: true });
                      }}
                      className="w-full text-xs font-semibold text-slate-600 hover:text-[#0b1f3b] cursor-pointer"
                    >
                      ← Back to Admin Login
                    </button>
                  </form>
                ) : mode === 'initial-setup' ? (
                  <form onSubmit={handleEmailSubmit} className="space-y-4">
                    <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-[#0b1f3b] leading-relaxed">
                      <strong>पहली बार ID व Password सेटअप:</strong> Owner खाते{' '}
                      <span className="font-mono font-bold">({setupOwnerEmailMasked || 'Owner'})</span>{' '}
                      के लिए अपना Admin ID और Password सेट करें। सेट होने के बाद यह सेटअप फॉर्म अपने आप लॉक हो जाएगा।
                    </div>

                    <div>
                      <label
                        htmlFor="setup-admin-username"
                        className="block text-xs font-bold text-slate-700 mb-1.5"
                      >
                        Choose Admin ID (यूज़र आईडी)
                      </label>
                      <div className="relative">
                        <UserCheck className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="setup-admin-username"
                          type="text"
                          required
                          minLength={3}
                          maxLength={32}
                          autoComplete="username"
                          value={setupUsername}
                          onChange={(e) => setSetupUsername(e.target.value)}
                          placeholder="owner या admin1"
                          className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1d4ed8] focus:border-[#1d4ed8] transition-colors"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="setup-admin-displayname"
                        className="block text-xs font-bold text-slate-700 mb-1.5"
                      >
                        Admin Name (प्रदर्शित नाम)
                      </label>
                      <input
                        id="setup-admin-displayname"
                        type="text"
                        maxLength={80}
                        value={setupDisplayName}
                        onChange={(e) => setSetupDisplayName(e.target.value)}
                        placeholder="Owner Admin"
                        className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1d4ed8] focus:border-[#1d4ed8] transition-colors"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="setup-admin-password"
                        className="block text-xs font-bold text-slate-700 mb-1.5"
                      >
                        Create Password (कम से कम 8 अक्षर)
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="setup-admin-password"
                          type={showSetupPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          maxLength={128}
                          autoComplete="new-password"
                          value={setupPassword}
                          onChange={(e) => setSetupPassword(e.target.value)}
                          placeholder="कम से कम 8 अक्षर का मजबूत पासवर्ड"
                          className="w-full pl-10 pr-11 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1d4ed8] focus:border-[#1d4ed8] transition-colors"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSetupPassword((prev) => !prev)}
                          aria-label={showSetupPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-[#0b1f3b] cursor-pointer"
                        >
                          {showSetupPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="setup-admin-confirm"
                        className="block text-xs font-bold text-slate-700 mb-1.5"
                      >
                        Confirm Password (पासवर्ड दोहराएं)
                      </label>
                      <div className="relative">
                        <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="setup-admin-confirm"
                          type={showSetupPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          maxLength={128}
                          autoComplete="new-password"
                          value={setupConfirmPassword}
                          onChange={(e) => setSetupConfirmPassword(e.target.value)}
                          placeholder="वही पासवर्ड दोबारा दर्ज करें"
                          className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1d4ed8] focus:border-[#1d4ed8] transition-colors"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submitting || googleSubmitting}
                      className="w-full py-3 px-4 text-sm font-bold text-white bg-gradient-to-r from-[#0b1f3b] to-[#1d4ed8] hover:from-[#102a52] hover:to-[#1e40af] rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-65"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
                          <span>ID व Password सेट हो रहे हैं...</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="w-4 h-4 text-amber-300" />
                          <span>Save ID &amp; Password &amp; Login</span>
                        </>
                      )}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleEmailSubmit} className="space-y-4">
                    {/* Email / Admin ID */}
                    <div>
                      <label
                        htmlFor="admin-email"
                        className="block text-xs font-bold text-slate-700 mb-1.5"
                      >
                        Admin ID / Email (यूज़र आईडी या ईमेल)
                      </label>
                      <div className="relative">
                        <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          id="admin-email"
                          type="text"
                          inputMode="email"
                          required
                          autoComplete="username"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="owner या admin@mpsarkariupdate.in"
                          className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1d4ed8] focus:border-[#1d4ed8] transition-colors"
                        />
                      </div>
                    </div>

                    {/* Password + Show/Hide Toggle */}
                    {mode === 'login' && (
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label
                            htmlFor="admin-password"
                            className="block text-xs font-bold text-slate-700"
                          >
                            Password (पासवर्ड)
                          </label>
                        </div>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            id="admin-password"
                            type={showPassword ? 'text' : 'password'}
                            required
                            autoComplete="current-password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="अपना पासवर्ड दर्ज करें"
                            className="w-full pl-10 pr-11 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1d4ed8] focus:border-[#1d4ed8] transition-colors"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((prev) => !prev)}
                            aria-label={showPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-[#0b1f3b] cursor-pointer"
                          >
                            {showPassword ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Remember Me + Forgot Password */}
                    {mode === 'login' && (
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={rememberMe}
                            onChange={(e) => setRememberMe(e.target.checked)}
                            className="w-4 h-4 rounded border-slate-300 text-[#1d4ed8] focus:ring-[#1d4ed8] cursor-pointer"
                          />
                          <span>Remember Admin ID</span>
                        </label>

                        <button
                          type="button"
                          onClick={() => {
                            setMode('reset');
                            setErrorMsg(null);
                            setInfoMsg(null);
                            clearAuthError();
                          }}
                          className="text-xs font-semibold text-[#1d4ed8] hover:text-[#0b1f3b] hover:underline cursor-pointer"
                        >
                          Forgot Password?
                        </button>
                      </div>
                    )}

                    {/* Submit Login Button with Loading Animation */}
                    <button
                      type="submit"
                      disabled={submitting || googleSubmitting}
                      className="w-full py-3 px-4 text-sm font-bold text-white bg-gradient-to-r from-[#0b1f3b] to-[#1d4ed8] hover:from-[#102a52] hover:to-[#1e40af] rounded-xl shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-65"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
                          <span>
                            {mode === 'login' ? 'लॉगिन हो रहा है...' : 'लिंक भेजा जा रहा है...'}
                          </span>
                        </>
                      ) : mode === 'login' ? (
                        <>
                          <ShieldCheck className="w-4 h-4 text-amber-300" />
                          <span>Login to Admin Dashboard</span>
                        </>
                      ) : (
                        <span>Send Password Reset Link</span>
                      )}
                    </button>

                    {mode === 'reset' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('login');
                          setErrorMsg(null);
                        }}
                        className="w-full text-xs font-semibold text-slate-600 hover:text-[#0b1f3b] cursor-pointer"
                      >
                        ← Back to Admin Login
                      </button>
                    )}
                  </form>
                )}

                {/* Divider */}
                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-slate-200" />
                  </div>
                  <div className="relative flex justify-center text-xs">
                    <span className="bg-white px-2.5 text-slate-500 font-medium">
                      or continue with Google
                    </span>
                  </div>
                </div>

                {/* Google Sign-In */}
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={submitting || googleSubmitting}
                  className="w-full py-2.5 px-4 border border-slate-300 rounded-xl bg-white hover:bg-slate-50 text-sm font-semibold text-slate-900 flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {googleSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-[#1d4ed8]" />
                      <span>Google सत्यापन हो रहा है...</span>
                    </>
                  ) : (
                    <>
                      <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                        />
                      </svg>
                      <span>Sign in with Google</span>
                    </>
                  )}
                </button>

                {/* Back to Homepage Button */}
                <div className="pt-3 border-t border-slate-100">
                  <Link
                    to="/"
                    className="w-full py-2.5 px-4 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-xs sm:text-sm font-bold text-[#0b1f3b] flex items-center justify-center gap-2 transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Back to Homepage (मुख्य पृष्ठ पर जाएं)</span>
                  </Link>
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
