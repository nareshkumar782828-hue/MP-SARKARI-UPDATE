import React, { useCallback, useEffect, useState } from 'react';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  linkWithCredential,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendEmailVerification,
  updatePassword,
  verifyBeforeUpdateEmail,
} from 'firebase/auth';
import { deleteDoc, doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Pencil,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  Wand2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { appCheckStatus, auth, db } from '../../firebase';
import { exportAllPortalDataBackup } from '../../services/firestoreService';
import { getAdminRequestHeaders, setMemorySessionToken } from '../../utils/adminApiHeaders';

interface ManagedAdminItem {
  id: string;
  firebaseUid: string;
  username: string;
  email: string;
  displayName: string;
  role: 'owner' | 'admin';
  isActive: boolean;
  hasPassword: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt: string;
}

export function AdminAccount() {
  const {
    user,
    emailVerified,
    adminProfile,
    isOwner,
    permissions,
    signInWithGoogle,
    sendResetPassword,
    refreshAuth,
    logout,
  } = useAuth();

  const [newEmail, setNewEmail] = useState('');
  const [needsEmailReauth, setNeedsEmailReauth] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Owner-only Normal Admin Manager state
  const [managedAdmins, setManagedAdmins] = useState<ManagedAdminItem[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(false);
  const [newAdminUsername, setNewAdminUsername] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [showNewAdminPassword, setShowNewAdminPassword] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<ManagedAdminItem | null>(null);
  const [editUsername, setEditUsername] = useState('');
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [adminActionBusyId, setAdminActionBusyId] = useState<string | null>(null);
  const [exportingBackup, setExportingBackup] = useState(false);

  const activeEmail = user?.email || adminProfile?.email || '';

  const fetchAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    return getAdminRequestHeaders(true);
  }, []);

  const generateStrongPassword = (): string => {
    const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
    const randomBytes = new Uint32Array(14);
    crypto.getRandomValues(randomBytes);
    return Array.from(randomBytes, (n) => charset[n % charset.length]).join('');
  };

  const loadManagedAdmins = useCallback(async () => {
    if (!isOwner || !permissions.canManageAdmins) return;
    setLoadingAdmins(true);
    try {
      const headers = await fetchAuthHeaders();
      const resp = await fetch('/api/auth/admins', {
        method: 'GET',
        credentials: 'include',
        headers,
      });
      if (resp.ok) {
        const data = (await resp.json()) as { admins?: ManagedAdminItem[] };
        setManagedAdmins(data.admins || []);
      }
    } catch {
      // ignore transient errors
    } finally {
      setLoadingAdmins(false);
    }
  }, [isOwner, permissions.canManageAdmins, fetchAuthHeaders]);

  useEffect(() => {
    void loadManagedAdmins();
  }, [loadManagedAdmins]);

  if (!adminProfile) return null;

  const showMsg = (type: 'ok' | 'err', text: string) => {
    setStatusMsg({ type, text });
  };

  const handleReauthGoogle = async (retryEmailUpdate = false) => {
    if (!isOwner) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      let activeFirebaseUser = auth.currentUser || user;
      if (!activeFirebaseUser) {
        await signInWithGoogle(true);
        activeFirebaseUser = auth.currentUser;
      } else {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({
          prompt: 'select_account',
          ...(activeEmail ? { login_hint: activeEmail } : {}),
        });
        const cred = await reauthenticateWithPopup(activeFirebaseUser, provider);
        activeFirebaseUser = cred.user;
      }

      if (activeFirebaseUser) {
        await activeFirebaseUser.getIdToken(true);
      }
      await refreshAuth();
      setNeedsEmailReauth(false);

      if (retryEmailUpdate && newEmail.trim() && activeFirebaseUser) {
        const targetEmail = newEmail.trim();
        await verifyBeforeUpdateEmail(activeFirebaseUser, targetEmail);
        showMsg(
          'ok',
          `Google session verified & verification link sent to ${targetEmail}. Email will update once verified.`
        );
        setNewEmail('');
        return;
      }

      showMsg('ok', 'Google session verified! You can now update sensitive security settings.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('auth/user-mismatch')) {
        showMsg(
          'err',
          `Please select the same Owner Google account (${activeEmail}) in the Google popup.`
        );
      } else if (msg.includes('auth/popup-blocked')) {
        showMsg(
          'err',
          'Browser blocked the Google verification popup. Please allow popups for this site and click "Verify Session with Google" again.'
        );
      } else if (msg.includes('auth/popup-closed-by-user')) {
        showMsg('err', 'Google verification popup was closed before completing verification.');
      } else {
        showMsg('err', msg || 'Re-authentication failed.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleChangeEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || !newEmail.trim()) return;
    if (!user) {
      setNeedsEmailReauth(true);
      showMsg(
        'err',
        'Firebase Google session is not active right now. Click "Verify with Google & Update Email" below to verify and continue.'
      );
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    try {
      const targetEmail = newEmail.trim();
      await verifyBeforeUpdateEmail(user, targetEmail);
      setNeedsEmailReauth(false);
      showMsg(
        'ok',
        `Verification link sent to ${targetEmail}. Email will update once verified.`
      );
      setNewEmail('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('requires-recent-login')) {
        setNeedsEmailReauth(true);
        showMsg(
          'err',
          'Recent Google verification is required before changing your admin email. Click "Verify with Google & Update Email" right inside the card below.'
        );
      } else {
        showMsg('err', msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      showMsg('err', 'New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showMsg('err', 'New password and confirmation do not match.');
      return;
    }
    setBusy(true);
    setStatusMsg(null);
    try {
      const headers = await fetchAuthHeaders();
      const resp = await fetch('/api/auth/change-password', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });
      const data = (await resp.json()) as { ok?: boolean; sessionToken?: string; message?: string };
      if (!resp.ok || !data.ok) {
        throw new Error(data.message || 'Could not update password.');
      }
      if (data.sessionToken) {
        setMemorySessionToken(data.sessionToken);
      }

      // Also link/sync Firebase Email/Password credential when Firebase session is active
      let firebaseSyncNote = '';
      if (user) {
        try {
          const hasPasswordProvider = user.providerData.some(
            (p) => p.providerId === 'password'
          );
          if (!hasPasswordProvider && user.email) {
            const cred = EmailAuthProvider.credential(user.email, newPassword);
            await linkWithCredential(user, cred);
          } else {
            if (currentPassword && user.email) {
              const cred = EmailAuthProvider.credential(user.email, currentPassword);
              await reauthenticateWithCredential(user, cred);
            }
            await updatePassword(user, newPassword);
          }
          await user.reload();
          await user.getIdToken(true);
          await refreshAuth();
        } catch (fbErr) {
          const fbMsg = fbErr instanceof Error ? fbErr.message : String(fbErr);
          if (fbMsg.includes('requires-recent-login')) {
            firebaseSyncNote =
              ' (Server Admin ID/Password updated; click "Verify Session with Google" if you also want to refresh Firebase credential sync.)';
          }
        }
      }

      const verifiedNow = Boolean(auth.currentUser?.emailVerified);
      showMsg(
        'ok',
        verifiedNow
          ? `${data.message || 'Admin password updated and securely hashed.'}${firebaseSyncNote}`
          : `${data.message || 'Admin password updated and securely hashed.'}${firebaseSyncNote} Note: Please verify your email banner above so Firestore writes stay enabled.`
      );
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Password update failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendPasswordReset = async () => {
    if (!activeEmail) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const msg = await sendResetPassword(activeEmail);
      showMsg('ok', msg);
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to send password reset email.');
    } finally {
      setBusy(false);
    }
  };

  const handleSendVerification = async () => {
    if (!user) return;
    setBusy(true);
    try {
      await sendEmailVerification(user);
      showMsg('ok', 'Verification email sent.');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Could not send verification email.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateNormalAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwner || !permissions.canManageAdmins) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const headers = await fetchAuthHeaders();
      const resp = await fetch('/api/auth/admins', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          username: newAdminUsername.trim(),
          email: newAdminEmail.trim(),
          displayName: newAdminName.trim() || newAdminUsername.trim(),
          password: newAdminPassword,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        admin?: ManagedAdminItem;
        message?: string;
      };
      if (!resp.ok || !data.ok || !data.admin) {
        throw new Error(data.message || 'Could not create Normal Admin account.');
      }

      // Sync Firestore /admins/{uid} RBAC doc when Owner has active Firebase session
      if (user && data.admin.firebaseUid) {
        try {
          await setDoc(doc(db, 'admins', data.admin.firebaseUid), {
            email: data.admin.email,
            username: data.admin.username,
            displayName: data.admin.displayName,
            role: 'admin',
            isActive: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Backend admin store remains authoritative
        }
      }

      showMsg(
        'ok',
        `Normal Admin "${data.admin.username}" (${data.admin.email}) created with hashed password. They can log in via Admin ID / Email + Password only.`
      );
      setNewAdminUsername('');
      setNewAdminEmail('');
      setNewAdminName('');
      setNewAdminPassword('');
      await loadManagedAdmins();
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to create Normal Admin.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleAdminStatus = async (item: ManagedAdminItem) => {
    if (!isOwner || item.role === 'owner') return;
    setAdminActionBusyId(item.id);
    setStatusMsg(null);
    try {
      const headers = await fetchAuthHeaders();
      const resp = await fetch(`/api/auth/admins/${encodeURIComponent(item.id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers,
        body: JSON.stringify({ isActive: !item.isActive }),
      });
      const data = (await resp.json()) as { ok?: boolean; admin?: ManagedAdminItem; message?: string };
      if (!resp.ok || !data.ok) {
        throw new Error(data.message || 'Status update failed.');
      }
      if (user && item.firebaseUid) {
        try {
          await setDoc(
            doc(db, 'admins', item.firebaseUid),
            {
              email: item.email,
              username: item.username,
              displayName: item.displayName,
              role: 'admin',
              isActive: !item.isActive,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        } catch {
          // ignore
        }
      }
      await loadManagedAdmins();
      showMsg(
        'ok',
        `${item.email} is now ${!item.isActive ? 'Active' : 'Disabled'}.`
      );
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to update admin status.');
    } finally {
      setAdminActionBusyId(null);
    }
  };

  const handleDeleteNormalAdmin = async (item: ManagedAdminItem) => {
    if (!isOwner || item.role === 'owner') return;
    setAdminActionBusyId(item.id);
    setStatusMsg(null);
    try {
      const headers = await fetchAuthHeaders();
      const resp = await fetch(`/api/auth/admins/${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers,
      });
      const data = (await resp.json()) as { ok?: boolean; firebaseUid?: string; message?: string };
      if (!resp.ok || !data.ok) {
        throw new Error(data.message || 'Delete failed.');
      }
      if (user && item.firebaseUid) {
        try {
          await deleteDoc(doc(db, 'admins', item.firebaseUid));
        } catch {
          // ignore
        }
      }
      await loadManagedAdmins();
      showMsg('ok', `Normal Admin ${item.email} deleted successfully.`);
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to delete admin.');
    } finally {
      setAdminActionBusyId(null);
    }
  };

  const handleOpenEditAdmin = (item: ManagedAdminItem) => {
    setEditingAdmin(item);
    setEditUsername(item.username);
    setEditDisplayName(item.displayName);
    setEditPassword('');
    setShowEditPassword(false);
  };

  const handleSaveEditedAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAdmin || !isOwner) return;
    if (editPassword && editPassword.length < 8) {
      showMsg('err', 'New password must be at least 8 characters long.');
      return;
    }
    setAdminActionBusyId(editingAdmin.id);
    setStatusMsg(null);
    try {
      const headers = await fetchAuthHeaders();
      const payload: Record<string, string> = {
        username: editUsername.trim(),
        displayName: editDisplayName.trim(),
      };
      if (editPassword.trim()) {
        payload.newPassword = editPassword;
      }
      const resp = await fetch(`/api/auth/admins/${encodeURIComponent(editingAdmin.id)}`, {
        method: 'PATCH',
        credentials: 'include',
        headers,
        body: JSON.stringify(payload),
      });
      const data = (await resp.json()) as { ok?: boolean; admin?: ManagedAdminItem; message?: string };
      if (!resp.ok || !data.ok || !data.admin) {
        throw new Error(data.message || 'Could not update admin ID/password.');
      }
      await loadManagedAdmins();
      if (editingAdmin.id === adminProfile?.id) {
        await refreshAuth();
      }
      showMsg(
        'ok',
        `Admin "${data.admin.username}" (${data.admin.email}) updated${editPassword ? ' with new hashed password' : ''}.`
      );
      setEditingAdmin(null);
      setEditPassword('');
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Failed to update admin credentials.');
    } finally {
      setAdminActionBusyId(null);
    }
  };

  const handleDownloadBackup = async () => {
    setExportingBackup(true);
    setStatusMsg(null);
    try {
      const backup = await exportAllPortalDataBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], {
        type: 'application/json;charset=utf-8',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mp-sarkari-update-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showMsg(
        'ok',
        `Portal JSON backup downloaded (${backup.counts.posts} posts, ${backup.counts.categories} categories).`
      );
    } catch (err) {
      showMsg('err', err instanceof Error ? err.message : 'Backup download failed.');
    } finally {
      setExportingBackup(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Admin Account &amp; Security</h1>
          <p className="text-sm text-slate-500">
            Role-based access control, hashed password management, and administrator security.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start">
          {isOwner && user && (
            <button
              type="button"
              disabled={exportingBackup}
              onClick={() => void handleDownloadBackup()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-[#0b1f3b] bg-amber-400 hover:bg-amber-300 rounded-lg cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              <span>{exportingBackup ? 'Exporting...' : 'Download JSON Backup'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Secure Logout</span>
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          className={`p-3.5 rounded-lg border text-sm ${
            statusMsg.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      {/* Profile Overview */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <ShieldCheck className="w-5 h-5 text-blue-900" />
            <span>
              {isOwner ? 'Authorized Owner Admin' : 'Authorized Normal Admin'}
            </span>
          </div>
          {isOwner && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleReauthGoogle(false)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-900 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              <span>{user ? 'Verify Session with Google' : 'Sign in / Verify with Google'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 pt-2 text-sm">
          <div>
            <p className="text-xs text-slate-500">Email</p>
            <p className="font-semibold text-slate-900 break-all">{activeEmail}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Admin ID</p>
            <p className="font-semibold text-slate-900 font-mono">{adminProfile.username}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Login Method</p>
            <p className="font-semibold text-emerald-700 inline-flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {adminProfile.authMethod === 'google'
                  ? 'Verified Google (Owner Only)'
                  : 'Admin ID / Email + Password'}
              </span>
            </p>
            {user && !emailVerified && (
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                {isOwner && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleReauthGoogle(false)}
                    className="text-xs font-bold text-amber-800 bg-amber-100 hover:bg-amber-200 px-2 py-0.5 rounded cursor-pointer"
                  >
                    Verify Now with Google
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSendVerification}
                  className="text-xs text-blue-900 underline cursor-pointer"
                >
                  Resend verification email
                </button>
              </div>
            )}
          </div>
          <div>
            <p className="text-xs text-slate-500">Role &amp; Permissions</p>
            <p className="font-semibold text-slate-900">
              {isOwner ? 'Owner Admin (Full Control)' : 'Normal Admin (Editorial Only)'}
            </p>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2 text-xs">
          <span className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
            Posts &amp; Categories: Allowed
          </span>
          <span className="px-2.5 py-1 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
            Analytics &amp; Notification Center: Allowed
          </span>
          <span
            className={`px-2.5 py-1 rounded border ${
              permissions.canManageWebsiteSettings
                ? 'bg-blue-50 text-blue-900 border-blue-200'
                : 'bg-slate-100 text-slate-500 border-slate-200'
            }`}
          >
            Website Settings: {permissions.canManageWebsiteSettings ? 'Owner Allowed' : 'Owner Only'}
          </span>
          <span
            className={`px-2.5 py-1 rounded border ${
              permissions.canManageAdmins
                ? 'bg-blue-50 text-blue-900 border-blue-200'
                : 'bg-slate-100 text-slate-500 border-slate-200'
            }`}
          >
            Manage Admins: {permissions.canManageAdmins ? 'Owner Allowed' : 'Owner Only'}
          </span>
          <span
            className={`px-2.5 py-1 rounded border ${
              appCheckStatus.active
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-amber-50 text-amber-800 border-amber-200'
            }`}
          >
            App Check:{' '}
            {appCheckStatus.active
              ? appCheckStatus.debugMode
                ? 'Debug/Test Mode'
                : 'Active (reCAPTCHA v3)'
              : 'Placeholder (Key Needed)'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Change Admin Email (Owner Only) */}
        {isOwner ? (
          <form
            onSubmit={handleChangeEmail}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Mail className="w-4 h-4 text-blue-900" />
              <span>Change Firebase Account Email</span>
            </div>
            <p className="text-xs text-slate-500">
              A verification link will be sent to the new address before Firebase updates it.
              Server Owner authorization continues to follow <code className="bg-slate-100 px-1 rounded">OWNER_ADMIN_EMAIL</code>.
            </p>
            {(needsEmailReauth || !user) && (
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-2">
                <p>
                  Firebase requires a fresh Google verification before updating your admin email.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleReauthGoogle(Boolean(newEmail.trim()))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                  <span>
                    {newEmail.trim()
                      ? 'Verify with Google & Update Email'
                      : 'Verify Session with Google'}
                  </span>
                </button>
              </div>
            )}
            <input
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="new-admin@example.com"
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-lg"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={busy || !user}
                className="px-4 py-2 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-60"
              >
                Send Verification &amp; Update Email
              </button>
              {user && !needsEmailReauth && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleReauthGoogle(false)}
                  className="px-3 py-2 text-xs font-semibold text-blue-900 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  Verify Session with Google
                </button>
              )}
            </div>
          </form>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <div className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Lock className="w-4 h-4 text-slate-600" />
              <span>Normal Admin Access Policy</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              आप <strong>Normal Admin</strong> भूमिका से लॉगिन हैं। सुरक्षा नीति के अनुसार:
            </p>
            <ul className="list-disc list-inside text-xs text-slate-600 space-y-1">
              <li>आप केवल Admin ID / Email और Password से लॉगिन कर सकते हैं।</li>
              <li>Google Login केवल अधिकृत Owner Admin के लिए आरक्षित है।</li>
              <li>अन्य एडमिन खाते और वेबसाइट सेटिंग्स केवल Owner Admin द्वारा प्रबंधित होते हैं।</li>
            </ul>
          </div>
        )}

        {/* Change Password & Reset Password */}
        <form
          onSubmit={handleChangePassword}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-3"
        >
          <div className="flex items-center gap-2 text-base font-bold text-slate-900">
            <KeyRound className="w-4 h-4 text-blue-900" />
            <span>Change / Reset Password</span>
          </div>
          {adminProfile.authMethod !== 'google' && (
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current Password"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          )}
          <input
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New Password (min 8 chars)"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <input
            type="password"
            required
            minLength={8}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Confirm New Password"
            className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-60"
            >
              Update Hashed Password
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleSendPasswordReset}
              className="text-xs font-semibold text-blue-900 hover:underline cursor-pointer"
            >
              Send Single-Use Reset Link to {activeEmail}
            </button>
          </div>
        </form>
      </div>

      {/* Owner-Only Normal Admin Users Management */}
      {isOwner && permissions.canManageAdmins && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-5 h-5 text-blue-900" />
                <span>Manage Normal Admin Accounts (Owner Only)</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Normal Admins can ONLY log in using their Admin ID / Email and Password. Google
                Sign-In is permanently blocked for non-Owner accounts.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadManagedAdmins()}
              disabled={loadingAdmins}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingAdmins ? 'animate-spin' : ''}`} />
              <span>Refresh List</span>
            </button>
          </div>

          <form
            onSubmit={handleCreateNormalAdmin}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200"
          >
            <input
              type="text"
              required
              minLength={3}
              value={newAdminUsername}
              onChange={(e) => setNewAdminUsername(e.target.value)}
              placeholder="Admin ID (e.g. editor1)"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            />
            <input
              type="email"
              required
              value={newAdminEmail}
              onChange={(e) => setNewAdminEmail(e.target.value)}
              placeholder="admin-email@gmail.com"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            />
            <input
              type="text"
              value={newAdminName}
              onChange={(e) => setNewAdminName(e.target.value)}
              placeholder="Display Name"
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            />
            <div className="relative flex items-center">
              <input
                type={showNewAdminPassword ? 'text' : 'password'}
                required
                minLength={8}
                value={newAdminPassword}
                onChange={(e) => setNewAdminPassword(e.target.value)}
                placeholder="Password (min 8 chars)"
                className="w-full pl-3 pr-14 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              />
              <button
                type="button"
                title="Generate Strong Password"
                onClick={() => {
                  setNewAdminPassword(generateStrongPassword());
                  setShowNewAdminPassword(true);
                }}
                className="absolute right-7 p-1 text-slate-500 hover:text-blue-900 cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label={showNewAdminPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowNewAdminPassword((v) => !v)}
                className="absolute right-1.5 p-1 text-slate-500 hover:text-blue-900 cursor-pointer"
              >
                {showNewAdminPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-[#0b1f3b] hover:bg-blue-900 rounded-lg cursor-pointer disabled:opacity-60"
            >
              <UserPlus className="w-3.5 h-3.5 text-amber-300" />
              <span>Add Normal Admin</span>
            </button>
          </form>

          {editingAdmin && (
            <form
              onSubmit={handleSaveEditedAdmin}
              className="p-4 rounded-xl bg-blue-50 border border-blue-200 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#0b1f3b]">
                  Edit ID / Reset Password: {editingAdmin.email}
                </p>
                <button
                  type="button"
                  onClick={() => setEditingAdmin(null)}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  minLength={3}
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  placeholder="Admin ID (min 3 chars)"
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                />
                <input
                  type="text"
                  required
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  placeholder="Display Name"
                  className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                />
                <div className="relative flex items-center">
                  <input
                    type={showEditPassword ? 'text' : 'password'}
                    minLength={8}
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    placeholder="New Password (optional)"
                    className="w-full pl-3 pr-14 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  />
                  <button
                    type="button"
                    title="Generate Strong Password"
                    onClick={() => {
                      setEditPassword(generateStrongPassword());
                      setShowEditPassword(true);
                    }}
                    className="absolute right-7 p-1 text-slate-500 hover:text-blue-900 cursor-pointer"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={showEditPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowEditPassword((v) => !v)}
                    className="absolute right-1.5 p-1 text-slate-500 hover:text-blue-900 cursor-pointer"
                  >
                    {showEditPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={adminActionBusyId === editingAdmin.id}
                  className="px-4 py-1.5 text-xs font-bold text-white bg-[#1d4ed8] hover:bg-blue-800 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  Save ID &amp; Password Changes
                </button>
              </div>
            </form>
          )}

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-700 font-bold">
                <tr>
                  <th className="px-3 py-2.5">Admin ID</th>
                  <th className="px-3 py-2.5">Email</th>
                  <th className="px-3 py-2.5">Role</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Login Mode</th>
                  <th className="px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {managedAdmins.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5 font-mono font-semibold text-slate-900">
                      {item.username}
                    </td>
                    <td className="px-3 py-2.5 text-slate-700">{item.email}</td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded font-bold ${
                          item.role === 'owner'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-blue-100 text-blue-900'
                        }`}
                      >
                        {item.role === 'owner' ? 'Owner Admin' : 'Normal Admin'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`px-2 py-0.5 rounded font-semibold ${
                          item.isActive
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {item.isActive ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-slate-600">
                      {item.role === 'owner' ? 'Google + ID/Password' : 'ID/Email + Password Only'}
                    </td>
                    <td className="px-3 py-2.5 text-right space-x-1.5 whitespace-nowrap">
                      <button
                        type="button"
                        disabled={adminActionBusyId === item.id}
                        onClick={() => handleOpenEditAdmin(item)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-blue-200 bg-blue-50 hover:bg-blue-100 font-semibold text-blue-900 cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>Edit ID / Pass</span>
                      </button>
                      {item.role !== 'owner' ? (
                        <>
                          <button
                            type="button"
                            disabled={adminActionBusyId === item.id}
                            onClick={() => void handleToggleAdminStatus(item)}
                            className="px-2.5 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 font-semibold text-slate-800 cursor-pointer"
                          >
                            {item.isActive ? 'Disable' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            disabled={adminActionBusyId === item.id}
                            onClick={() => void handleDeleteNormalAdmin(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-red-200 bg-red-50 hover:bg-red-100 font-semibold text-red-700 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        </>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-slate-400">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Protected
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
                {managedAdmins.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-3 py-4 text-center text-slate-500">
                      Loading admin accounts...
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
