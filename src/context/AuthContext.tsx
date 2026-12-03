import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  confirmPasswordReset,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  setPersistence,
  signInWithCustomToken,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  verifyPasswordResetCode,
  type User,
} from 'firebase/auth';
import { auth } from '../firebase';
import { bootstrapDatabaseIfEmpty } from '../services/firestoreService';
import { getAdminRequestHeaders, setMemorySessionToken } from '../utils/adminApiHeaders';

export type AdminRole = 'owner' | 'admin';

export interface AdminPermissions {
  canManagePosts: boolean;
  canManageCategories: boolean;
  canViewAnalytics: boolean;
  canManageNotifications: boolean;
  canManageWebsiteSettings: boolean;
  canManageAdmins: boolean;
  canManageSecuritySettings: boolean;
}

export interface AdminSessionUser {
  id: string;
  uid: string;
  email: string;
  username: string;
  displayName: string;
  role: AdminRole;
  authMethod: 'google' | 'password';
  permissions: AdminPermissions;
}

const DEFAULT_DENIED_PERMISSIONS: AdminPermissions = {
  canManagePosts: false,
  canManageCategories: false,
  canViewAnalytics: false,
  canManageNotifications: false,
  canManageWebsiteSettings: false,
  canManageAdmins: false,
  canManageSecuritySettings: false,
};

export interface InitialSetupStatus {
  needsInitialSetup: boolean;
  ownerUsername: string;
  ownerEmailMasked: string;
  envPasswordConfigured?: boolean;
}

interface AuthContextValue {
  user: User | null;
  emailVerified: boolean;
  adminProfile: AdminSessionUser | null;
  role: AdminRole | null;
  isOwner: boolean;
  isAdmin: boolean;
  permissions: AdminPermissions;
  loading: boolean;
  authError: string | null;
  sessionInvalidatedReason: string | null;
  getSetupStatus: () => Promise<InitialSetupStatus>;
  setupInitialCredentials: (payload: {
    username: string;
    displayName?: string;
    password: string;
    confirmPassword: string;
    rememberMe?: boolean;
  }) => Promise<string>;
  signInWithGoogle: (rememberMe?: boolean) => Promise<void>;
  signInWithEmail: (identifier: string, password: string, rememberMe?: boolean) => Promise<void>;
  sendResetPassword: (identifier: string) => Promise<string>;
  verifyResetToken: (token: string) => Promise<{
    valid: boolean;
    emailMasked?: string;
    displayName?: string;
    message?: string;
  }>;
  completeResetPassword: (token: string, newPassword: string, confirmPassword: string) => Promise<string>;
  verifyFirebaseOobCode: (oobCode: string) => Promise<string>;
  completeFirebaseOobReset: (oobCode: string, newPassword: string) => Promise<void>;
  sendVerification: () => Promise<void>;
  refreshAuth: () => Promise<void>;
  forceClearAuthState: (reasonMessage?: string) => Promise<void>;
  verifySessionFreshness: () => Promise<{ authenticated: boolean; invalidated: boolean; reason?: string }>;
  logout: () => Promise<void>;
  clearAuthError: () => void;
  clearSessionInvalidatedReason: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState<boolean>(false);
  const [adminProfile, setAdminProfile] = useState<AdminSessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [sessionInvalidatedReason, setSessionInvalidatedReason] = useState<string | null>(null);
  const manualAuthLockRef = useRef(false);

  const forceClearAuthState = useCallback(async (reasonMessage?: string) => {
    manualAuthLockRef.current = true;
    try {
      setMemorySessionToken(null);
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'include',
          headers: { 'X-Requested-With': 'XMLHttpRequest' },
        });
      } catch {
        // ensure client state still clears
      }
      if (auth.currentUser) {
        try {
          await signOut(auth);
        } catch {
          // ignore signOut failure
        }
      }
      setAdminProfile(null);
      setUser(null);
      setEmailVerified(false);
      setAuthError(null);
      if (reasonMessage) {
        setSessionInvalidatedReason(reasonMessage);
      }
    } finally {
      manualAuthLockRef.current = false;
    }
  }, []);

  const evaluateUserAuthorization = useCallback(async (firebaseUser: User | null) => {
    setUser(firebaseUser);
    setEmailVerified(Boolean(firebaseUser?.emailVerified));
    try {
      const headers = await getAdminRequestHeaders(false);
      if (firebaseUser) {
        try {
          const idToken = await firebaseUser.getIdToken();
          headers.Authorization = `Bearer ${idToken}`;
        } catch {
          // fallback to session cookie or in-memory session token
        }
      }

      const resp = await fetch('/api/auth/session', {
        method: 'GET',
        credentials: 'include',
        headers,
      });

      if (resp.ok) {
        const data = (await resp.json()) as {
          authenticated?: boolean;
          invalidated?: boolean;
          reason?: string | null;
          user?: AdminSessionUser | null;
        };
        if (data.invalidated) {
          setMemorySessionToken(null);
          try {
            await fetch('/api/auth/logout', {
              method: 'POST',
              credentials: 'include',
              headers: { 'X-Requested-With': 'XMLHttpRequest' },
            });
          } catch {
            // ignore
          }
          if (auth.currentUser) {
            await signOut(auth);
          }
          setUser(null);
          setEmailVerified(false);
          setAdminProfile(null);
          setSessionInvalidatedReason(
            'पासवर्ड अपडेट होने के कारण पुराना सेशन अमान्य कर दिया गया है। कृपया नए पासवर्ड से लॉगिन करें।'
          );
          return;
        }
        if (data.authenticated && data.user) {
          // Strict check: if Firebase session is Google, must be Owner role
          const usedGoogleProvider = Boolean(
            firebaseUser?.providerData?.some((p) => p.providerId === 'google.com')
          );
          if (usedGoogleProvider && data.user.role !== 'owner') {
            await fetch('/api/auth/logout', {
              method: 'POST',
              credentials: 'include',
              headers: { 'X-Requested-With': 'XMLHttpRequest' },
            });
            setMemorySessionToken(null);
            await signOut(auth);
            setUser(null);
            setAdminProfile(null);
            setAuthError(
              'Access Denied: Google Login केवल अधिकृत Owner Admin के लिए सुरक्षित है।'
            );
            return;
          }

          if (firebaseUser && data.user.uid && firebaseUser.uid !== data.user.uid) {
            await fetch('/api/auth/logout', {
              method: 'POST',
              credentials: 'include',
              headers: { 'X-Requested-With': 'XMLHttpRequest' },
            });
            setMemorySessionToken(null);
            await signOut(auth);
            setUser(null);
            setAdminProfile(null);
            setAuthError(
              'Session UID Mismatch: कृपया पुनः लॉगिन करें ताकि Backend और Firebase Auth UID सिंक रहें।'
            );
            return;
          }

          setAdminProfile(data.user);
          if (firebaseUser && firebaseUser.email) {
            void bootstrapDatabaseIfEmpty(
              firebaseUser.uid,
              firebaseUser.email,
              data.user.role
            );
          }
          return;
        }
      }

      // Not authorized by backend
      setAdminProfile(null);
      if (firebaseUser) {
        const isGoogleAccount = firebaseUser.providerData.some(
          (p) => p.providerId === 'google.com'
        );
        if (isGoogleAccount) {
          await signOut(auth);
          setUser(null);
          setAuthError(
            'Access Denied: यह Google ईमेल अधिकृत Owner Admin नहीं है। कृपया अधिकृत Owner Google खाते से लॉगिन करें।'
          );
        }
      }
    } catch {
      setAdminProfile(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const verifySessionFreshness = useCallback(async (): Promise<{
    authenticated: boolean;
    invalidated: boolean;
    reason?: string;
  }> => {
    try {
      const headers = await getAdminRequestHeaders(false);
      const resp = await fetch('/api/auth/session', {
        method: 'GET',
        credentials: 'include',
        headers,
      });
      if (!resp.ok) {
        return { authenticated: false, invalidated: false };
      }
      const data = (await resp.json()) as {
        authenticated?: boolean;
        invalidated?: boolean;
        reason?: string | null;
        user?: AdminSessionUser | null;
      };
      if (data.invalidated) {
        await forceClearAuthState(
          'पासवर्ड अपडेट होने के कारण पुराना सेशन अमान्य कर दिया गया है। कृपया नए पासवर्ड से पुनः लॉगिन करें।'
        );
        return {
          authenticated: false,
          invalidated: true,
          reason: data.reason || 'PASSWORD_UPDATED',
        };
      }
      return {
        authenticated: Boolean(data.authenticated && data.user),
        invalidated: false,
      };
    } catch {
      return { authenticated: false, invalidated: false };
    }
  }, [forceClearAuthState]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      if (manualAuthLockRef.current) return;
      void evaluateUserAuthorization(firebaseUser);
    });
    return () => unsub();
  }, [evaluateUserAuthorization]);

  const signInWithGoogle = async (rememberMe = true) => {
    setAuthError(null);
    setSessionInvalidatedReason(null);
    manualAuthLockRef.current = true;
    try {
      await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(auth, provider);
      const googleCred = GoogleAuthProvider.credentialFromResult(cred);
      try {
        await cred.user.reload();
      } catch {
        // non-blocking reload
      }
      const idToken = await cred.user.getIdToken(true);

      const resp = await fetch('/api/auth/verify-google', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          idToken,
          googleIdToken: googleCred?.idToken || undefined,
          rememberMe,
        }),
      });

      const data = (await resp.json()) as {
        authenticated?: boolean;
        errorCode?: string;
        sessionToken?: string;
        user?: AdminSessionUser;
        message?: string;
      };

      if (!resp.ok || !data.authenticated || !data.user) {
        setMemorySessionToken(null);
        if (data.errorCode !== 'EMAIL_NOT_VERIFIED') {
          await signOut(auth);
          setUser(null);
          setEmailVerified(false);
        } else {
          setUser(cred.user);
          setEmailVerified(Boolean(cred.user.emailVerified));
        }
        setAdminProfile(null);
        const deniedMsg =
          data.message ||
          'Access Denied: Google Login केवल अधिकृत Owner Admin के लिए सुरक्षित है।';
        setAuthError(deniedMsg);
        throw new Error(deniedMsg);
      }

      setMemorySessionToken(data.sessionToken || null);
      setUser(cred.user);
      setEmailVerified(Boolean(cred.user.emailVerified));
      setAdminProfile(data.user);
      if (cred.user.email) {
        void bootstrapDatabaseIfEmpty(cred.user.uid, cred.user.email, data.user.role);
      }
    } finally {
      manualAuthLockRef.current = false;
      setLoading(false);
    }
  };

  const getSetupStatus = useCallback(async (): Promise<InitialSetupStatus> => {
    const resp = await fetch('/api/auth/setup-status', {
      method: 'GET',
      credentials: 'include',
    });
    if (!resp.ok) {
      return {
        needsInitialSetup: false,
        ownerUsername: 'owner',
        ownerEmailMasked: 'na***@gmail.com',
      };
    }
    return (await resp.json()) as InitialSetupStatus;
  }, []);

  const setupInitialCredentials = async (payload: {
    username: string;
    displayName?: string;
    password: string;
    confirmPassword: string;
    rememberMe?: boolean;
  }): Promise<string> => {
    setAuthError(null);
    manualAuthLockRef.current = true;
    try {
      const rememberMe = payload.rememberMe ?? true;
      await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);

      const resp = await fetch('/api/auth/setup-initial-password', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          username: payload.username.trim(),
          displayName: payload.displayName?.trim(),
          password: payload.password,
          confirmPassword: payload.confirmPassword,
          rememberMe,
        }),
      });

      const data = (await resp.json()) as {
        ok?: boolean;
        authenticated?: boolean;
        sessionToken?: string;
        customToken?: string;
        user?: AdminSessionUser;
        message?: string;
      };

      if (!resp.ok || !data.authenticated || !data.user) {
        const errMsg = data.message || 'Admin ID व Password सेट करने में त्रुटि हुई।';
        setAuthError(errMsg);
        throw new Error(errMsg);
      }

      setMemorySessionToken(data.sessionToken || null);

      if (data.customToken) {
        try {
          const fbCred = await signInWithCustomToken(auth, data.customToken);
          setUser(fbCred.user);
        } catch {
          // non-blocking
        }
      }

      setAdminProfile(data.user);
      if (auth.currentUser?.email) {
        void bootstrapDatabaseIfEmpty(
          auth.currentUser.uid,
          auth.currentUser.email,
          data.user.role
        );
      }
      return data.message || 'Admin ID और Password सफलतापूर्वक सेट हो गए हैं।';
    } finally {
      manualAuthLockRef.current = false;
      setLoading(false);
    }
  };

  const signInWithEmail = async (identifier: string, password: string, rememberMe = true) => {
    setAuthError(null);
    setSessionInvalidatedReason(null);
    manualAuthLockRef.current = true;
    try {
      await setPersistence(auth, rememberMe ? browserLocalPersistence : browserSessionPersistence);
      const cleanIdentifier = identifier.trim();

      const resp = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ identifier: cleanIdentifier, password, rememberMe }),
      });

      const data = (await resp.json()) as {
        authenticated?: boolean;
        sessionToken?: string;
        user?: AdminSessionUser;
        customToken?: string;
        firebasePasswordMatch?: boolean;
        message?: string;
      };

      if (!resp.ok || !data.authenticated || !data.user) {
        const errMsg = data.message || 'अमान्य Admin ID / ईमेल या पासवर्ड।';
        setAuthError(errMsg);
        throw new Error(errMsg);
      }

      setMemorySessionToken(data.sessionToken || null);

      // Sync Firebase Client SDK session when possible so Firestore rules match request.auth
      if (data.customToken) {
        try {
          const fbCred = await signInWithCustomToken(auth, data.customToken);
          setUser(fbCred.user);
          setEmailVerified(Boolean(fbCred.user.emailVerified));
        } catch {
          // non-blocking if custom token fails
        }
      } else if (data.firebasePasswordMatch && data.user.email) {
        try {
          const fbCred = await signInWithEmailAndPassword(auth, data.user.email, password);
          setUser(fbCred.user);
          setEmailVerified(Boolean(fbCred.user.emailVerified));
        } catch {
          // non-blocking; backend session remains valid
        }
      }

      setAdminProfile(data.user);
      if (auth.currentUser?.email) {
        void bootstrapDatabaseIfEmpty(
          auth.currentUser.uid,
          auth.currentUser.email,
          data.user.role
        );
      }
    } finally {
      manualAuthLockRef.current = false;
      setLoading(false);
    }
  };

  const sendResetPassword = async (identifier: string): Promise<string> => {
    setAuthError(null);
    const resp = await fetch('/api/auth/forgot-password', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ identifier: identifier.trim() }),
    });
    const data = (await resp.json()) as { ok?: boolean; message?: string };
    if (!resp.ok || !data.ok) {
      throw new Error(data.message || 'पासवर्ड रीसेट लिंक भेजने में त्रुटि हुई।');
    }
    return (
      data.message || 'आपकी सत्यापित ईमेल पर पासवर्ड रीसेट लिंक भेज दिया गया है।'
    );
  };

  const verifyResetToken = async (token: string) => {
    const resp = await fetch(`/api/auth/verify-reset-token?token=${encodeURIComponent(token)}`, {
      method: 'GET',
      credentials: 'include',
    });
    const data = (await resp.json()) as {
      valid?: boolean;
      emailMasked?: string;
      displayName?: string;
      message?: string;
    };
    return {
      valid: Boolean(resp.ok && data.valid),
      emailMasked: data.emailMasked,
      displayName: data.displayName,
      message: data.message,
    };
  };

  const completeResetPassword = async (
    token: string,
    newPassword: string,
    confirmPassword: string
  ): Promise<string> => {
    const resp = await fetch('/api/auth/reset-password', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ token, newPassword, confirmPassword }),
    });
    const data = (await resp.json()) as { ok?: boolean; message?: string };
    if (!resp.ok || !data.ok) {
      throw new Error(data.message || 'नया पासवर्ड सेव करने में त्रुटि हुई।');
    }
    const successMsg =
      data.message || 'पासवर्ड सफलतापूर्वक अपडेट हो गया है। कृपया नए पासवर्ड से लॉगिन करें।';
    await forceClearAuthState(successMsg);
    return successMsg;
  };

  const verifyFirebaseOobCode = async (oobCode: string): Promise<string> => {
    return verifyPasswordResetCode(auth, oobCode);
  };

  const completeFirebaseOobReset = async (oobCode: string, newPassword: string): Promise<void> => {
    const resetEmail = await verifyPasswordResetCode(auth, oobCode);
    await confirmPasswordReset(auth, oobCode, newPassword);
    try {
      const cred = await signInWithEmailAndPassword(auth, resetEmail, newPassword);
      const idToken = await cred.user.getIdToken(true);
      await fetch('/api/auth/sync-firebase-reset', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ idToken, newPassword }),
      });
    } catch {
      // Login route also prioritizes Firebase Auth when allowFirebasePasswordSync is active
    }
    await forceClearAuthState(
      'पासवर्ड सफलतापूर्वक अपडेट हो गया है। पुराना सेशन साफ़ कर दिया गया है—कृपया नए पासवर्ड से लॉगिन करें।'
    );
  };

  const sendVerification = async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
  };

  const refreshAuth = async () => {
    if (auth.currentUser) {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      setEmailVerified(Boolean(auth.currentUser.emailVerified));
    }
    await evaluateUserAuthorization(auth.currentUser);
  };

  const logout = async () => {
    await forceClearAuthState();
  };

  const role: AdminRole | null = adminProfile?.role || null;
  const isOwner = role === 'owner';
  const isAdmin = Boolean(adminProfile);
  const permissions = adminProfile?.permissions || DEFAULT_DENIED_PERMISSIONS;

  return (
    <AuthContext.Provider
      value={{
        user,
        emailVerified,
        adminProfile,
        role,
        isOwner,
        isAdmin,
        permissions,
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
        clearAuthError: () => setAuthError(null),
        clearSessionInvalidatedReason: () => setSessionInvalidatedReason(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
