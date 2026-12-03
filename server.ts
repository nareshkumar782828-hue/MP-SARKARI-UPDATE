import 'dotenv/config';
import crypto from 'crypto';
import dns from 'dns';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import http from 'http';
import https from 'https';
import path from 'path';
import Parser from 'rss-parser';
import nodemailer from 'nodemailer';

dns.setDefaultResultOrder('ipv4first');
import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type App as FirebaseAdminApp,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';

function getCliArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) {
    return process.argv[idx + 1];
  }
  return undefined;
}

const PORT = Number(getCliArg('--port') || process.env.PORT || 3000);
const HOST = getCliArg('--host') || process.env.HOST || '0.0.0.0';
const ROOT_DIR = process.cwd();
const OWNER_ADMIN_EMAIL = (
  process.env.OWNER_ADMIN_EMAIL?.trim() || 'nareshkumar782828@gmail.com'
).toLowerCase();
const OWNER_FIREBASE_UID =
  process.env.OWNER_FIREBASE_UID?.trim() || '7tTSsC9Sv0fuTBiNrU905aspwhZ2';
const BOOTSTRAPPED_ADMIN_EMAIL = OWNER_ADMIN_EMAIL;
const AUTO_CHECK_INTERVAL_MS = 30 * 60 * 1000;
const SESSION_COOKIE_NAME = 'mp_admin_session';
const RESET_TOKEN_TTL_MS = 15 * 60 * 1000;
const AUTH_STORE_DIR = path.join(ROOT_DIR, '.auth_data');
const AUTH_STORE_FILE = path.join(AUTH_STORE_DIR, 'admin_auth.json');

interface FirebaseConfigFile {
  projectId?: string;
  apiKey?: string;
  firestoreDatabaseId?: string;
  messagingSenderId?: string;
}

function loadFirebaseConfig(): FirebaseConfigFile {
  try {
    const configPath = path.join(ROOT_DIR, 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf-8')) as FirebaseConfigFile;
    }
  } catch (err) {
    console.error('Could not read firebase-applet-config.json:', err);
  }
  return {};
}

let firebaseAdminApp: FirebaseAdminApp | null = null;
let firebaseAdminReady = false;
let firebaseTokenVerifierApp: FirebaseAdminApp | null = null;

function isValidFirebaseProjectId(projectId?: string): projectId is string {
  return Boolean(
    projectId &&
      projectId.trim().length > 0 &&
      projectId.trim() !== 'remixed-project-id'
  );
}

function getFirebaseTokenVerifierApp(cfg: FirebaseConfigFile): FirebaseAdminApp | null {
  if (firebaseAdminApp) return firebaseAdminApp;
  if (firebaseTokenVerifierApp) return firebaseTokenVerifierApp;
  const existingApps = getApps();
  if (existingApps.length > 0) {
    firebaseTokenVerifierApp = existingApps[0];
    return firebaseTokenVerifierApp;
  }
  if (!isValidFirebaseProjectId(cfg.projectId)) {
    return null;
  }
  try {
    firebaseTokenVerifierApp = initializeApp({
      projectId: cfg.projectId.trim(),
    });
    return firebaseTokenVerifierApp;
  } catch (err) {
    console.warn('Could not initialize Firebase token verifier app:', err);
    return null;
  }
}

function initFirebaseAdminIfConfigured(cfg: FirebaseConfigFile): boolean {
  const existingApps = getApps();
  if (firebaseAdminReady && existingApps.length > 0) {
    firebaseAdminApp = existingApps[0];
    return true;
  }
  const saRaw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  const hasAdc = Boolean(process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim());
  if (!saRaw && !hasAdc) {
    return false;
  }
  try {
    if (saRaw) {
      const parsed = JSON.parse(saRaw) as ServiceAccount;
      firebaseAdminApp = initializeApp({
        credential: cert(parsed),
        projectId: cfg.projectId || parsed.projectId,
      });
    } else {
      firebaseAdminApp = initializeApp({
        credential: applicationDefault(),
        projectId: cfg.projectId,
      });
    }
    firebaseAdminReady = true;
    firebaseTokenVerifierApp = firebaseAdminApp;
    return true;
  } catch (err) {
    console.error('Failed to initialize firebase-admin SDK:', err);
    return false;
  }
}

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

function getPermissionsForRole(role: AdminRole): AdminPermissions {
  if (role === 'owner') {
    return {
      canManagePosts: true,
      canManageCategories: true,
      canViewAnalytics: true,
      canManageNotifications: true,
      canManageWebsiteSettings: true,
      canManageAdmins: true,
      canManageSecuritySettings: true,
    };
  }
  return {
    canManagePosts: true,
    canManageCategories: true,
    canViewAnalytics: true,
    canManageNotifications: true,
    canManageWebsiteSettings: false,
    canManageAdmins: false,
    canManageSecuritySettings: false,
  };
}

interface StoredAdminRecord {
  id: string;
  firebaseUid?: string;
  username: string;
  email: string;
  displayName: string;
  role: AdminRole;
  isActive: boolean;
  passwordHash?: string;
  allowFirebasePasswordSync?: boolean;
  passwordChangedAt?: string;
  sessionVersion: number;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
}

interface StoredResetToken {
  id: string;
  tokenHash: string;
  adminId: string;
  email: string;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
  invalidatedAt: string | null;
}

interface AuthStoreData {
  sessionSecret: string;
  admins: StoredAdminRecord[];
  resetTokens: StoredResetToken[];
}

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

function verifyPasswordScrypt(password: string, storedHash: string | undefined): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, hexDigest] = parts;
  if (!salt || !hexDigest) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(hexDigest, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

function hashResetToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function getEnvOwnerPassword(): string {
  return process.env.ADMIN_LOGIN_PASSWORD?.trim() || '';
}

function timingSafeCompareSecret(input: string, secret: string): boolean {
  if (!input || !secret) return false;
  const a = crypto.createHash('sha256').update(input).digest();
  const b = crypto.createHash('sha256').update(secret).digest();
  return crypto.timingSafeEqual(a, b);
}

function needsInitialPasswordSetup(store: AuthStoreData): boolean {
  if (getEnvOwnerPassword()) return false;
  return !store.admins.some((a) => Boolean(a.passwordHash));
}

function validateAdminUsername(raw: string | undefined): string {
  return (raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
}

function readAuthStore(): AuthStoreData {
  const nowIso = new Date().toISOString();
  let data: AuthStoreData | null = null;
  try {
    if (fs.existsSync(AUTH_STORE_FILE)) {
      const raw = fs.readFileSync(AUTH_STORE_FILE, 'utf-8');
      data = JSON.parse(raw) as AuthStoreData;
    }
  } catch (err) {
    console.error('Failed to read auth store:', err);
  }

  let dirty = false;
  if (!data || typeof data !== 'object') {
    data = {
      sessionSecret: process.env.AUTH_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex'),
      admins: [],
      resetTokens: [],
    };
    dirty = true;
  }
  if (!data.sessionSecret) {
    data.sessionSecret = process.env.AUTH_SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
    dirty = true;
  }
  if (!Array.isArray(data.admins)) {
    data.admins = [];
    dirty = true;
  }
  if (!Array.isArray(data.resetTokens)) {
    data.resetTokens = [];
    dirty = true;
  }

  const ownerIdx = data.admins.findIndex(
    (a) => a.role === 'owner' || a.email.toLowerCase() === OWNER_ADMIN_EMAIL
  );
  if (ownerIdx === -1) {
    data.admins.unshift({
      id: 'owner_primary',
      firebaseUid: OWNER_FIREBASE_UID,
      username: 'owner',
      email: OWNER_ADMIN_EMAIL,
      displayName: 'Owner Admin',
      role: 'owner',
      isActive: true,
      sessionVersion: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    dirty = true;
  } else {
    const existingOwner = data.admins[ownerIdx];
    if (
      existingOwner.email.toLowerCase() !== OWNER_ADMIN_EMAIL ||
      existingOwner.role !== 'owner' ||
      existingOwner.firebaseUid !== OWNER_FIREBASE_UID
    ) {
      data.admins[ownerIdx] = {
        ...existingOwner,
        firebaseUid: OWNER_FIREBASE_UID,
        email: OWNER_ADMIN_EMAIL,
        role: 'owner',
        isActive: true,
        updatedAt: nowIso,
      };
      dirty = true;
    }
  }

  if (dirty) {
    writeAuthStore(data);
  }
  return data;
}

function writeAuthStore(data: AuthStoreData): void {
  if (!fs.existsSync(AUTH_STORE_DIR)) {
    fs.mkdirSync(AUTH_STORE_DIR, { recursive: true, mode: 0o700 });
  }
  const nowMs = Date.now();
  // Prune old expired/used reset tokens older than 7 days to keep file bounded
  const pruned: AuthStoreData = {
    ...data,
    resetTokens: data.resetTokens.filter((t) => nowMs - Date.parse(t.createdAt) < 7 * 24 * 60 * 60 * 1000),
  };
  const tmpFile = `${AUTH_STORE_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(pruned, null, 2), { encoding: 'utf-8', mode: 0o600 });
  fs.renameSync(tmpFile, AUTH_STORE_FILE);
}

function getEffectiveSessionSecret(store: AuthStoreData): string {
  return process.env.AUTH_SESSION_SECRET?.trim() || store.sessionSecret;
}

interface SessionPayload {
  sub: string;
  uid: string;
  email: string;
  role: AdminRole;
  authMethod: 'google' | 'password';
  sv: number;
  iat: number;
  exp: number;
}

function signSessionToken(payload: SessionPayload, secret: string): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string, secret: string): SessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf-8');
  const expectedBuf = Buffer.from(expectedSig, 'utf-8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as SessionPayload;
    if (!parsed || !parsed.sub || !parsed.email || !parsed.role || !parsed.exp) return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie || '';
  const result: Record<string, string> = {};
  if (!header) return result;
  for (const part of header.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key) {
      try {
        result[key] = decodeURIComponent(val);
      } catch {
        result[key] = val;
      }
    }
  }
  return result;
}

function setSessionCookie(
  res: Response,
  token: string,
  req: Request,
  rememberMe: boolean
): void {
  const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    isSecure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (rememberMe) {
    parts.push(`Max-Age=${7 * 24 * 60 * 60}`);
  }
  if (isSecure) {
    parts.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(res: Response, req: Request): void {
  const isSecure = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    isSecure ? 'SameSite=None' : 'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isSecure) {
    parts.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

interface VerifiedAdminUser {
  id: string;
  uid: string;
  email: string;
  username: string;
  displayName: string;
  role: AdminRole;
  authMethod: 'google' | 'password';
  permissions: AdminPermissions;
}

interface AuthedRequest extends Request {
  adminUser?: VerifiedAdminUser;
}

interface VerifiedFirebaseIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  signInProvider: string;
  providerIds: string[];
  authTimeMs?: number;
}

async function verifyGoogleOAuthIdToken(
  googleIdToken: string,
  cfg: FirebaseConfigFile & { oAuthClientId?: string }
): Promise<{ email: string; emailVerified: boolean; sub: string } | null> {
  if (!googleIdToken || googleIdToken.length < 20) return null;
  try {
    const resp = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(googleIdToken)}`
    );
    if (!resp.ok) return null;
    const info = (await resp.json()) as {
      email?: string;
      email_verified?: string | boolean;
      sub?: string;
      aud?: string;
      iss?: string;
      exp?: string;
    };
    const validIss =
      info.iss === 'accounts.google.com' || info.iss === 'https://accounts.google.com';
    const emailVerified = info.email_verified === true || info.email_verified === 'true';
    if (!validIss || !info.email || !info.sub || !emailVerified) {
      return null;
    }
    if (cfg.oAuthClientId && info.aud && info.aud !== cfg.oAuthClientId) {
      return null;
    }
    if (info.exp && Number(info.exp) * 1000 < Date.now()) {
      return null;
    }
    return {
      email: info.email.toLowerCase(),
      emailVerified: true,
      sub: info.sub,
    };
  } catch {
    return null;
  }
}

async function verifyFirebaseIdToken(
  idToken: string,
  cfg: FirebaseConfigFile
): Promise<VerifiedFirebaseIdentity | null> {
  if (!idToken || idToken.length < 20) return null;

  const verifierApp = getFirebaseTokenVerifierApp(cfg);
  if (verifierApp) {
    try {
      const decoded = await getAuth(verifierApp).verifyIdToken(idToken);
      if (decoded.email) {
        const firebaseClaims = (
          decoded as { firebase?: { sign_in_provider?: string; identities?: Record<string, unknown> } }
        ).firebase;
        const signInProvider = firebaseClaims?.sign_in_provider || '';
        const providerIds = Object.keys(firebaseClaims?.identities || {});
        return {
          uid: decoded.uid,
          email: decoded.email.toLowerCase(),
          emailVerified: decoded.email_verified === true,
          displayName: String((decoded as { name?: string }).name || decoded.email.split('@')[0]),
          signInProvider,
          providerIds:
            signInProvider && !providerIds.includes(signInProvider)
              ? [signInProvider, ...providerIds]
              : providerIds,
          authTimeMs: typeof decoded.auth_time === 'number' ? decoded.auth_time * 1000 : undefined,
        };
      }
    } catch (err) {
      const errCode = (err as { code?: string })?.code || 'verify_failed';
      console.warn('[auth] verifyIdToken primary check failed:', errCode);
      // Do not fall back on explicitly invalid/expired signatures unless cert fetch failed
      if (
        errCode === 'auth/id-token-expired' ||
        errCode === 'auth/argument-error' ||
        errCode === 'auth/invalid-id-token'
      ) {
        return null;
      }
    }
  }

  if (!cfg.apiKey) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(cfg.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) {
      console.warn('[auth] accounts:lookup rejected token with status:', resp.status);
      return null;
    }
    const data = (await resp.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        displayName?: string;
        disabled?: boolean;
        validSince?: string;
        providerUserInfo?: Array<{ providerId?: string }>;
      }>;
    };
    const user = data.users?.[0];
    if (!user || !user.localId || !user.email || user.disabled) {
      return null;
    }
    const providerIds = (user.providerUserInfo || [])
      .map((p) => p.providerId || '')
      .filter(Boolean);
    const validSinceSec = user.validSince ? Number(user.validSince) : NaN;
    return {
      uid: user.localId,
      email: user.email.toLowerCase(),
      emailVerified: user.emailVerified === true,
      displayName: user.displayName || user.email.split('@')[0],
      signInProvider: providerIds.includes('google.com') ? 'google.com' : providerIds[0] || '',
      providerIds,
      authTimeMs: Number.isFinite(validSinceSec) ? validSinceSec * 1000 : undefined,
    };
  } catch (err) {
    console.warn('[auth] accounts:lookup fallback error:', err instanceof Error ? err.message : err);
    return null;
  }
}

interface VerifyAdminDetailedResult {
  user: VerifiedAdminUser | null;
  invalidated?: boolean;
  invalidationReason?: 'PASSWORD_UPDATED' | 'SESSION_REVOKED';
  passwordChangedAt?: string;
}

async function verifyAdminRequestDetailed(
  req: Request,
  cfg: FirebaseConfigFile
): Promise<VerifyAdminDetailedResult> {
  const store = readAuthStore();
  const cookies = parseCookies(req);
  const headerSessionToken = (req.get('x-admin-session') || '').trim();
  const sessionToken = cookies[SESSION_COOKIE_NAME] || headerSessionToken;

  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  let invalidatedResult: VerifyAdminDetailedResult | null = null;

  const verifySignedAdminSession = async (
    token: string,
    firebaseBearerToken: string
  ): Promise<VerifiedAdminUser | null> => {
    const payload = verifySessionToken(token, getEffectiveSessionSecret(store));
    if (!payload) return null;
    const record = store.admins.find(
      (a) => a.id === payload.sub || a.email.toLowerCase() === payload.email.toLowerCase()
    );
    if (!record || !record.isActive) {
      invalidatedResult = { user: null, invalidated: true, invalidationReason: 'SESSION_REVOKED' };
      return null;
    }
    if (record.sessionVersion !== payload.sv) {
      invalidatedResult = {
        user: null,
        invalidated: true,
        invalidationReason: record.passwordChangedAt ? 'PASSWORD_UPDATED' : 'SESSION_REVOKED',
        passwordChangedAt: record.passwordChangedAt,
      };
      return null;
    }
    if (record.passwordChangedAt) {
      const changedAtMs = Date.parse(record.passwordChangedAt);
      if (Number.isFinite(changedAtMs) && payload.iat < changedAtMs - 2000) {
        invalidatedResult = {
          user: null,
          invalidated: true,
          invalidationReason: 'PASSWORD_UPDATED',
          passwordChangedAt: record.passwordChangedAt,
        };
        return null;
      }
    }

    const isOwnerRecord =
      record.role === 'owner' || record.email.toLowerCase() === OWNER_ADMIN_EMAIL;
    if (isOwnerRecord) {
      if (
        record.email.toLowerCase() !== OWNER_ADMIN_EMAIL ||
        record.firebaseUid !== OWNER_FIREBASE_UID ||
        payload.uid !== OWNER_FIREBASE_UID
      ) {
        return null;
      }
    } else if (payload.authMethod === 'google') {
      return null;
    }

    const expectedUid = isOwnerRecord
      ? OWNER_FIREBASE_UID
      : record.firebaseUid || payload.uid || record.id;

    // If client also passes a separate Firebase ID Token, ensure its UID and email match the signed session
    if (firebaseBearerToken && firebaseBearerToken !== token) {
      const fbCheck = await verifyFirebaseIdToken(firebaseBearerToken, cfg);
      if (!fbCheck || fbCheck.uid !== expectedUid) {
        return null;
      }
      if (isOwnerRecord && fbCheck.email.toLowerCase() !== OWNER_ADMIN_EMAIL) {
        return null;
      }
    }

    const effectiveRole: AdminRole = isOwnerRecord ? 'owner' : 'admin';
    return {
      id: record.id,
      uid: expectedUid,
      email: record.email,
      username: record.username,
      displayName: record.displayName,
      role: effectiveRole,
      authMethod: payload.authMethod,
      permissions: getPermissionsForRole(effectiveRole),
    };
  };

  if (sessionToken) {
    const cookieVerified = await verifySignedAdminSession(sessionToken, bearerToken);
    if (cookieVerified) {
      return { user: cookieVerified };
    }
    // If the signed session was explicitly invalidated (e.g. password updated), do NOT fall back to a stale Firebase token
    if (invalidatedResult) {
      return invalidatedResult;
    }
  }

  if (!bearerToken) return { user: null };

  // Support in-memory signed session Bearer token for cross-site preview iframe contexts
  if (bearerToken.split('.').length === 2) {
    const bearerSessionUser = await verifySignedAdminSession(bearerToken, '');
    if (bearerSessionUser) {
      return { user: bearerSessionUser };
    }
    if (invalidatedResult) {
      return invalidatedResult;
    }
  }

  const fbUser = await verifyFirebaseIdToken(bearerToken, cfg);
  if (!fbUser || fbUser.emailVerified !== true) return { user: null };

  const isGoogleAuth =
    fbUser.signInProvider === 'google.com' ||
    (fbUser.providerIds.includes('google.com') && !fbUser.providerIds.includes('password'));

  const isStrictOwner =
    fbUser.uid === OWNER_FIREBASE_UID &&
    fbUser.email.toLowerCase() === OWNER_ADMIN_EMAIL &&
    fbUser.emailVerified === true;

  // Enforce: Google Sign-In is ONLY allowed for authorized Owner Admin (strict UID + verified Email)
  if (isGoogleAuth && !isStrictOwner) {
    return { user: null };
  }

  // Never allow a mismatched Firebase UID to claim Owner access via email alone
  if (fbUser.email.toLowerCase() === OWNER_ADMIN_EMAIL && !isStrictOwner) {
    return { user: null };
  }

  if (isStrictOwner) {
    const owner = store.admins.find((a) => a.email.toLowerCase() === OWNER_ADMIN_EMAIL);
    if (owner?.passwordChangedAt) {
      const changedAtMs = Date.parse(owner.passwordChangedAt);
      if (Number.isFinite(changedAtMs) && (!fbUser.authTimeMs || fbUser.authTimeMs < changedAtMs - 5000)) {
        return {
          user: null,
          invalidated: true,
          invalidationReason: 'PASSWORD_UPDATED',
          passwordChangedAt: owner.passwordChangedAt,
        };
      }
    }
    return {
      user: {
        id: owner?.id || 'owner_primary',
        uid: OWNER_FIREBASE_UID,
        email: OWNER_ADMIN_EMAIL,
        username: owner?.username || 'owner',
        displayName: owner?.displayName || fbUser.displayName,
        role: 'owner',
        authMethod: isGoogleAuth ? 'google' : 'password',
        permissions: getPermissionsForRole('owner'),
      },
    };
  }

  const storeAdmin = store.admins.find(
    (a) => a.email.toLowerCase() === fbUser.email && a.isActive
  );
  if (storeAdmin && !isGoogleAuth) {
    if (storeAdmin.passwordChangedAt) {
      const changedAtMs = Date.parse(storeAdmin.passwordChangedAt);
      if (Number.isFinite(changedAtMs) && (!fbUser.authTimeMs || fbUser.authTimeMs < changedAtMs - 5000)) {
        return {
          user: null,
          invalidated: true,
          invalidationReason: 'PASSWORD_UPDATED',
          passwordChangedAt: storeAdmin.passwordChangedAt,
        };
      }
    }
    if (storeAdmin.firebaseUid !== fbUser.uid) {
      storeAdmin.firebaseUid = fbUser.uid;
      storeAdmin.updatedAt = new Date().toISOString();
      writeAuthStore(store);
    }
    return {
      user: {
        id: storeAdmin.id,
        uid: fbUser.uid,
        email: storeAdmin.email,
        username: storeAdmin.username,
        displayName: storeAdmin.displayName,
        role: 'admin',
        authMethod: 'password',
        permissions: getPermissionsForRole('admin'),
      },
    };
  }

  if (!isGoogleAuth && cfg.projectId && cfg.firestoreDatabaseId) {
    try {
      const docUrl = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents/admins/${encodeURIComponent(fbUser.uid)}`;
      const adminDocResp = await fetch(docUrl, {
        headers: { Authorization: `Bearer ${bearerToken}` },
      });
      if (adminDocResp.ok) {
        const docJson = (await adminDocResp.json()) as {
          fields?: { isActive?: { booleanValue?: boolean }; displayName?: { stringValue?: string } };
        };
        if (docJson.fields?.isActive?.booleanValue === true) {
          return {
            user: {
              id: fbUser.uid,
              uid: fbUser.uid,
              email: fbUser.email,
              username: fbUser.email.split('@')[0],
              displayName: docJson.fields?.displayName?.stringValue || fbUser.displayName,
              role: 'admin',
              authMethod: 'password',
              permissions: getPermissionsForRole('admin'),
            },
          };
        }
      }
    } catch {
      // ignore fallback check errors
    }
  }

  return { user: null };
}

async function verifyAdminRequest(
  req: Request,
  cfg: FirebaseConfigFile
): Promise<VerifiedAdminUser | null> {
  const result = await verifyAdminRequestDetailed(req, cfg);
  return result.user;
}

function isSafeExternalHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (!host) return false;
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '[::1]' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host.endsWith('.localhost')
    ) {
      return false;
    }
    // Block private IPv4 ranges
    if (/^127\./.test(host)) return false;
    if (/^10\./.test(host)) return false;
    if (/^192\.168\./.test(host)) return false;
    if (/^169\.254\./.test(host)) return false;
    const m172 = host.match(/^172\.(\d+)\./);
    if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return false;
    if (/^(fc|fd|fe80)/i.test(host.replace(/^\[|\]$/g, ''))) return false;
    return true;
  } catch {
    return false;
  }
}

function canonicalizeUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl.trim());
    const removeParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid'];
    for (const key of removeParams) {
      u.searchParams.delete(key);
    }
    u.hash = '';
    const cleaned = u.toString();
    return cleaned.endsWith('/') && u.pathname !== '/' ? cleaned.slice(0, -1) : cleaned;
  } catch {
    return rawUrl.trim();
  }
}

function computeUniqueId(sourceId: string, canonicalUrl: string, title: string): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${sourceId}::${canonicalUrl.toLowerCase()}::${title.trim().toLowerCase()}`)
    .digest('hex');
  return `gn_${hash.slice(0, 28)}`;
}

function extractPdfUrl(item: { link?: string; enclosure?: { url?: string }; content?: string }): string {
  if (item.enclosure?.url && /\.pdf(\?|$)/i.test(item.enclosure.url)) {
    return item.enclosure.url.trim().slice(0, 950);
  }
  if (item.link && /\.pdf(\?|$)/i.test(item.link)) {
    return item.link.trim().slice(0, 950);
  }
  const match = (item.content || '').match(/https?:\/\/[^\s"'<>]+\.pdf(?:\?[^\s"'<>]*)?/i);
  if (match && match[0] && isSafeExternalHttpUrl(match[0])) {
    return match[0].slice(0, 950);
  }
  return '';
}

function stripHtml(raw: string): string {
  return raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 900);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const BROWSER_FETCH_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, application/json, text/html;q=0.9, */*;q=0.8',
  'Accept-Language': 'en-IN,en;q=0.9,hi;q=0.8',
};

const robotsCache = new Map<string, { disallowAll: boolean; disallowedPrefixes: string[]; checkedAt: number }>();
async function checkRobotsAllowed(targetUrl: string): Promise<{ allowed: boolean; reason?: string }> {
  try {
    const parsed = new URL(targetUrl);
    const origin = parsed.origin;
    let rules = robotsCache.get(origin);
    if (!rules || Date.now() - rules.checkedAt > 60 * 60 * 1000) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2000);
      try {
        const res = await fetch(`${origin}/robots.txt`, {
          method: 'GET',
          signal: controller.signal,
          headers: { 'User-Agent': BROWSER_FETCH_HEADERS['User-Agent'] },
        });
        clearTimeout(timer);
        if (!res.ok) {
          rules = { disallowAll: false, disallowedPrefixes: [], checkedAt: Date.now() };
        } else {
          const text = await res.text();
          // Parse User-agent: * section conservatively
          const starSectionMatch = text.match(/User-agent:\s*\*([\s\S]*?)(?=User-agent:|$)/i);
          const starBody = starSectionMatch ? starSectionMatch[1] : '';
          const disallows = [...starBody.matchAll(/^Disallow:\s*([^\r\n#]*)/gim)]
            .map((m) => m[1].trim())
            .filter(Boolean);
          const disallowAll = disallows.some((p) => p === '/');
          rules = {
            disallowAll,
            disallowedPrefixes: disallows.filter((p) => p !== '/' && p.startsWith('/')),
            checkedAt: Date.now(),
          };
        }
      } catch {
        clearTimeout(timer);
        rules = { disallowAll: false, disallowedPrefixes: [], checkedAt: Date.now() };
      }
      robotsCache.set(origin, rules);
    }

    if (rules.disallowAll) {
      return { allowed: false, reason: 'robots.txt specifies Disallow: / for automated agents' };
    }
    const reqPath = parsed.pathname || '/';
    const blockedPrefix = rules.disallowedPrefixes.find((prefix) => reqPath.startsWith(prefix));
    if (blockedPrefix) {
      return { allowed: false, reason: `robots.txt disallows path ${blockedPrefix}` };
    }
    return { allowed: true };
  } catch {
    return { allowed: true };
  }
}

function classifyNetworkFailure(err: unknown): { isBlocked: boolean; message: string } {
  if (!err || typeof err !== 'object') {
    return { isBlocked: false, message: 'Unknown network failure' };
  }
  const e = err as { name?: string; code?: string; message?: string; cause?: { code?: string; message?: string } };
  const code = e.cause?.code || e.code || '';
  if (e.name === 'AbortError' || code === 'UND_ERR_CONNECT_TIMEOUT' || code === 'ETIMEDOUT' || e.message === 'TIMEOUT') {
    return {
      isBlocked: true,
      message: 'Cloud IP Blocked / Timeout — official portal did not answer TCP/TLS handshake from cloud server IP',
    };
  }
  if (code === 'ECONNRESET' || code === 'ERR_SSL_UNEXPECTED_MESSAGE') {
    return {
      isBlocked: true,
      message: `Blocked / Connection reset (${code}) — official firewall rejected automated connection`,
    };
  }
  if (code === 'EAI_AGAIN' || code === 'ENOTFOUND') {
    return {
      isBlocked: false,
      message: `DNS lookup failed (${code}) — verify portal domain or provide an active official URL`,
    };
  }
  if (code === 'ECONNREFUSED') {
    return {
      isBlocked: false,
      message: 'Connection refused by official server (ECONNREFUSED)',
    };
  }
  return {
    isBlocked: false,
    message: (e.cause?.message || e.message || 'Network request failed').slice(0, 260),
  };
}

function fetchViaNodeHttp1(
  targetUrl: string,
  timeoutMs: number,
  acceptHeader?: string,
  redirectsLeft = 3
): Promise<{ status: number; contentType: string; text: string }> {
  return new Promise((resolve, reject) => {
    if (!isSafeExternalHttpUrl(targetUrl)) {
      reject(new Error('Unsafe redirect URL blocked'));
      return;
    }
    const parsed = new URL(targetUrl);
    const transport = parsed.protocol === 'https:' ? https : http;
    const req = transport.get(
      targetUrl,
      {
        timeout: timeoutMs,
        headers: {
          ...BROWSER_FETCH_HEADERS,
          ...(acceptHeader ? { Accept: acceptHeader } : {}),
        },
      },
      (res) => {
        const status = res.statusCode || 0;
        const location = res.headers.location;
        if (status >= 300 && status < 400 && location && redirectsLeft > 0) {
          res.resume();
          try {
            const nextUrl = new URL(location, targetUrl).toString();
            fetchViaNodeHttp1(nextUrl, timeoutMs, acceptHeader, redirectsLeft - 1)
              .then(resolve)
              .catch(reject);
          } catch (err) {
            reject(err);
          }
          return;
        }
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer | string) => {
          chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
        });
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          const ct = String(res.headers['content-type'] || '');
          resolve({ status, contentType: ct, text });
        });
      }
    );
    req.on('timeout', () => {
      const err = new Error('TIMEOUT') as Error & { code?: string };
      err.code = 'ETIMEDOUT';
      req.destroy(err);
    });
    req.on('error', reject);
  });
}

async function fetchTextWithTimeout(
  url: string,
  timeoutMs = 9500,
  acceptHeader?: string
): Promise<{ status: number; contentType: string; text: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        ...BROWSER_FETCH_HEADERS,
        ...(acceptHeader ? { Accept: acceptHeader } : {}),
      },
    });
    const contentType = res.headers.get('content-type') || '';
    const text = await res.text();
    return { status: res.status, contentType, text };
  } catch (err) {
    const e = err as { code?: string; cause?: { code?: string }; message?: string };
    const code = e?.cause?.code || e?.code || '';
    // Fallback to HTTP/1.1 Node native HTTPS when ALPN/HTTP2 TLS negotiation fails (e.g., ibps.in)
    if (
      code === 'ERR_SSL_UNEXPECTED_MESSAGE' ||
      (e?.message && /unexpected message|ALPN|HTTP\/2/i.test(e.message))
    ) {
      return fetchViaNodeHttp1(url, timeoutMs, acceptHeader);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  async function next(): Promise<void> {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx]);
    }
  }
  const workers = Array.from({ length: Math.min(limit, items.length) }, () => next());
  await Promise.all(workers);
  return results;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;|&rsquo;|&lsquo;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&ndash;|&mdash;/g, '-')
    .replace(/\\u0026/g, '&')
    .replace(/\\"/g, '"')
    .replace(/\\\\\//g, '/');
}

function slugToReadableTitle(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    const parts = u.pathname.split('/').filter(Boolean);
    const pdfSegment = [...parts].reverse().find((p) => /\.pdf$/i.test(p));
    const tail = pdfSegment || parts[parts.length - 1] || u.hostname;
    const cleaned = decodeURIComponent(tail.replace(/\+/g, ' '))
      .replace(/\.(html?|aspx?|php|jsp|pdf)$/i, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned || cleaned.length < 3) return u.hostname;
    return cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase()).slice(0, 180);
  } catch {
    return rawUrl.slice(0, 180);
  }
}

interface SourceCheckInput {
  id: string;
  departmentName?: string;
  name?: string;
  govLevel?: 'Central' | 'State';
  state?: string;
  category?: string;
  officialUrl?: string;
  url?: string;
  rssFeedUrl?: string;
  feedUrl?: string;
  apiEndpoint?: string;
  sourceType: 'rss' | 'api' | 'sitemap' | 'html' | 'manual';
  categorySlug?: string;
}

interface CheckedNotificationResult {
  uniqueId: string;
  sourceId: string;
  department: string;
  govLevel: 'Central' | 'State';
  state: string;
  category: string;
  title: string;
  description: string;
  sourceUrl: string;
  pdfUrl: string;
  publishDate: string;
  detectedAt: string;
  verificationMethod: 'rss' | 'api' | 'sitemap' | 'html';
}

interface CheckedSourceOutcome {
  sourceId: string;
  sourceName: string;
  status: 'success' | 'blocked' | 'error' | 'unsupported' | 'needs_config' | 'manual';
  connectionStatus: 'connected' | 'blocked' | 'failed' | 'unsupported' | 'needs_config' | 'manual';
  itemsFound: number;
  errorMessage: string;
  durationMs: number;
  checkedAt: string;
}

async function fetchPublishedSlugsFromFirestore(
  cfg: FirebaseConfigFile
): Promise<{ posts: Array<{ slug: string; updatedAt?: string }>; categories: string[] }> {
  if (!cfg.projectId || !cfg.firestoreDatabaseId) {
    return { posts: [], categories: [] };
  }
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents:runQuery`;
  const posts: Array<{ slug: string; updatedAt?: string }> = [];
  const categories: string[] = [];

  try {
    const postRes = await fetch(baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'posts' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'status' },
              op: 'EQUAL',
              value: { stringValue: 'published' },
            },
          },
          limit: 1000,
        },
      }),
    });
    if (postRes.ok) {
      const rows = (await postRes.json()) as Array<{
        document?: {
          fields?: {
            slug?: { stringValue?: string };
            updatedAt?: { timestampValue?: string };
          };
        };
      }>;
      for (const row of rows) {
        const slug = row.document?.fields?.slug?.stringValue;
        const updatedAt = row.document?.fields?.updatedAt?.timestampValue;
        if (slug) posts.push({ slug, updatedAt });
      }
    }

    const catRes = await fetch(baseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'categories' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'isActive' },
              op: 'EQUAL',
              value: { booleanValue: true },
            },
          },
          limit: 50,
        },
      }),
    });
    if (catRes.ok) {
      const rows = (await catRes.json()) as Array<{
        document?: { fields?: { slug?: { stringValue?: string } } };
      }>;
      for (const row of rows) {
        const slug = row.document?.fields?.slug?.stringValue;
        if (slug) categories.push(slug);
      }
    }
  } catch (err) {
    console.warn('Sitemap Firestore query failed:', err);
  }
  return { posts, categories };
}

function buildEmailHtml(params: {
  eventType: 'alert' | 'test' | 'error_alert' | 'daily_summary';
  title: string;
  department: string;
  category: string;
  state: string;
  govLevel: string;
  publishDate: string;
  officialUrl: string;
  pdfUrl?: string;
  dashboardUrl: string;
  extraNote?: string;
}): string {
  const badgeColor =
    params.eventType === 'error_alert'
      ? '#b91c1c'
      : params.eventType === 'daily_summary'
      ? '#0f766e'
      : '#1e3a8a';
  const heading =
    params.eventType === 'test'
      ? 'Test Alert – MP SARKARI UPDATE'
      : params.eventType === 'error_alert'
      ? 'Source Error Alert – MP SARKARI UPDATE'
      : params.eventType === 'daily_summary'
      ? 'Daily Notification Summary – MP SARKARI UPDATE'
      : 'New Government Notification – MP SARKARI UPDATE';

  return `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 640px; margin: 0 auto; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 10px; overflow: hidden;">
      <div style="background: ${badgeColor}; color: #ffffff; padding: 18px 24px;">
        <h2 style="margin: 0; font-size: 18px; letter-spacing: 0.3px;">${escapeHtml(heading)}</h2>
        <p style="margin: 4px 0 0; font-size: 12px; opacity: 0.9;">All India Government Notification Center</p>
      </div>
      <div style="padding: 22px 24px; color: #0f172a; font-size: 14px; line-height: 1.6;">
        <p style="margin-top: 0;"><strong>Title:</strong> ${escapeHtml(params.title)}</p>
        <table style="width: 100%; border-collapse: collapse; margin: 14px 0; font-size: 13px;">
          <tr><td style="padding: 6px 0; color: #475569; width: 140px;"><strong>Department:</strong></td><td>${escapeHtml(params.department)}</td></tr>
          <tr><td style="padding: 6px 0; color: #475569;"><strong>Category:</strong></td><td>${escapeHtml(params.category)}</td></tr>
          <tr><td style="padding: 6px 0; color: #475569;"><strong>Level / State:</strong></td><td>${escapeHtml(params.govLevel)} • ${escapeHtml(params.state)}</td></tr>
          <tr><td style="padding: 6px 0; color: #475569;"><strong>Publish Date:</strong></td><td>${escapeHtml(params.publishDate)}</td></tr>
          <tr><td style="padding: 6px 0; color: #475569;"><strong>Official URL:</strong></td><td><a href="${escapeHtml(params.officialUrl)}" style="color: #1d4ed8;">${escapeHtml(params.officialUrl)}</a></td></tr>
          ${
            params.pdfUrl
              ? `<tr><td style="padding: 6px 0; color: #475569;"><strong>Official PDF:</strong></td><td><a href="${escapeHtml(params.pdfUrl)}" style="color: #b91c1c;">View / Download Original PDF</a></td></tr>`
              : ''
          }
        </table>
        ${
          params.extraNote
            ? `<div style="background: #f8fafc; border-left: 4px solid ${badgeColor}; padding: 10px 14px; margin: 14px 0; font-size: 13px;">${escapeHtml(params.extraNote)}</div>`
            : ''
        }
        <div style="margin-top: 20px;">
          <a href="${escapeHtml(params.dashboardUrl)}" style="display: inline-block; background: #1e3a8a; color: #ffffff; text-decoration: none; font-weight: 600; padding: 10px 18px; border-radius: 6px;">Open Admin Notification Center</a>
        </div>
      </div>
      <div style="background: #f1f5f9; padding: 12px 24px; font-size: 11px; color: #64748b;">
        Sent from MP SARKARI UPDATE server-side alert engine. Always review official documents before publishing.
      </div>
    </div>
  `;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  const getClientIp = (req: Request): string => {
    const cfIp = req.headers['cf-connecting-ip'];
    if (typeof cfIp === 'string' && cfIp.trim()) return cfIp.trim();
    if (Array.isArray(cfIp) && cfIp[0]?.trim()) return cfIp[0].trim();
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim()) return xff.split(',')[0].trim();
    return req.ip || req.socket.remoteAddress || 'unknown';
  };

  const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>();
  const createRateLimiter = (opts: { windowMs: number; max: number; keyPrefix: string }) => {
    return (req: Request, res: Response, next: NextFunction) => {
      const now = Date.now();
      if (rateLimitBuckets.size > 5000) {
        for (const [k, v] of rateLimitBuckets.entries()) {
          if (v.resetAt <= now) rateLimitBuckets.delete(k);
        }
      }
      const bucketKey = `${opts.keyPrefix}:${getClientIp(req)}`;
      const current = rateLimitBuckets.get(bucketKey);
      if (!current || current.resetAt <= now) {
        rateLimitBuckets.set(bucketKey, { count: 1, resetAt: now + opts.windowMs });
        next();
        return;
      }
      if (current.count >= opts.max) {
        const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
        res.setHeader('Retry-After', String(retryAfterSec));
        res.status(429).json({
          ok: false,
          error: 'RATE_LIMITED',
          message: `बहुत अधिक अनुरोध प्राप्त हुए। कृपया ${retryAfterSec} सेकंड बाद पुनः प्रयास करें।`,
        });
        return;
      }
      current.count += 1;
      next();
    };
  };

  const authRateLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 30,
    keyPrefix: 'auth',
  });
  const adminActionRateLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    max: 30,
    keyPrefix: 'admin-act',
  });

  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader(
      'Content-Security-Policy',
      "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com"
    );
    if (req.path === '/admin' || req.path.startsWith('/admin/') || req.path.startsWith('/api/')) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
      res.setHeader('Cache-Control', 'private, no-store');
    }
    next();
  });

  // Same-origin CSRF check for cookie-authenticated API mutations
  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const method = req.method.toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      next();
      return;
    }

    const originHeader = req.get('origin');
    const refererHeader = req.get('referer');
    const rawHost = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim().toLowerCase();

    const extractHost = (rawUrl: string): string => {
      try {
        return new URL(rawUrl).host.toLowerCase();
      } catch {
        return '';
      }
    };

    if (originHeader) {
      const originHost = extractHost(originHeader);
      if (!originHost || (rawHost && originHost !== rawHost)) {
        res.status(403).json({ error: 'Forbidden: Cross-origin state mutation blocked.' });
        return;
      }
    } else if (refererHeader) {
      const refererHost = extractHost(refererHeader);
      if (!refererHost || (rawHost && refererHost !== rawHost)) {
        res.status(403).json({ error: 'Forbidden: Cross-origin referer blocked.' });
        return;
      }
    } else if (!req.headers.authorization && !req.get('x-requested-with')) {
      const cookies = parseCookies(req);
      if (cookies[SESSION_COOKIE_NAME]) {
        res.status(403).json({ error: 'Forbidden: Explicit origin or API header required.' });
        return;
      }
    }

    next();
  });

  app.use(
    [
      '/api/auth/verify-google',
      '/api/auth/login',
      '/api/auth/setup-initial-password',
      '/api/auth/forgot-password',
      '/api/auth/reset-password',
      '/api/auth/sync-firebase-reset',
      '/api/auth/change-password',
    ],
    authRateLimiter
  );
  app.use(
    [
      '/api/notifications/send-email',
      '/api/notifications/test-email',
      '/api/notifications/send-push',
      '/api/notifications/test-push',
      '/api/notifications/test-source',
      '/api/notifications/refresh-all',
      '/api/notifications/check-sources',
    ],
    adminActionRateLimiter
  );

  const firebaseCfg = loadFirebaseConfig();
  initFirebaseAdminIfConfigured(firebaseCfg);
  // Ensure auth store and owner record exist on boot
  readAuthStore();

  const rssParser = new Parser({
    timeout: 8000,
    headers: {
      'User-Agent': 'MP-Sarkari-Update-Monitor/2.0 (+https://mp-sarkari-update)',
      Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
    },
  });

  const requireAdminAuth = async (req: AuthedRequest, res: Response, next: NextFunction) => {
    const verified = await verifyAdminRequest(req, firebaseCfg);
    if (!verified) {
      res.status(401).json({ error: 'Unauthorized: Valid verified Admin session or token required.' });
      return;
    }
    req.adminUser = verified;
    next();
  };

  const requireOwnerAuth = async (req: AuthedRequest, res: Response, next: NextFunction) => {
    const verified = await verifyAdminRequest(req, firebaseCfg);
    if (!verified) {
      res.status(401).json({ error: 'Unauthorized: Valid verified Owner Admin session required.' });
      return;
    }
    if (verified.role !== 'owner') {
      res.status(403).json({ error: 'Access Denied: Only the authorized Owner Admin can perform this action.' });
      return;
    }
    req.adminUser = verified;
    next();
  };

  // ==================== AUTHENTICATION, RBAC & PASSWORD RESET ROUTES ====================

  function buildPublicUser(user: VerifiedAdminUser) {
    return {
      id: user.id,
      uid: user.uid,
      email: user.email,
      username: user.username,
      displayName: user.displayName,
      role: user.role,
      authMethod: user.authMethod,
      permissions: user.permissions,
    };
  }

  function sanitizeStoredAdmin(a: StoredAdminRecord) {
    return {
      id: a.id,
      firebaseUid: a.firebaseUid || '',
      username: a.username,
      email: a.email,
      displayName: a.displayName,
      role: a.role,
      isActive: a.isActive,
      hasPassword: Boolean(a.passwordHash),
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
      lastLoginAt: a.lastLoginAt || '',
    };
  }

  app.get('/api/auth/setup-status', (_req: Request, res: Response) => {
    const store = readAuthStore();
    const owner = store.admins.find(
      (a) => a.role === 'owner' || a.email.toLowerCase() === OWNER_ADMIN_EMAIL
    );
    const ownerEmail = owner?.email || OWNER_ADMIN_EMAIL;
    const ownerEmailMasked = ownerEmail.replace(/(^.{2}).*(@.*$)/, '$1***$2');
    res.json({
      needsInitialSetup: needsInitialPasswordSetup(store),
      ownerUsername: owner?.username || 'owner',
      ownerEmailMasked,
      envPasswordConfigured: Boolean(getEnvOwnerPassword()),
    });
  });

  app.post('/api/auth/setup-initial-password', async (req: Request, res: Response) => {
    const store = readAuthStore();
    if (!needsInitialPasswordSetup(store)) {
      res.status(409).json({
        ok: false,
        authenticated: false,
        errorCode: 'ALREADY_CONFIGURED',
        message: 'प्रारंभिक Admin ID और Password पहले से सेट हैं। कृपया अपने Admin ID और Password से लॉगिन करें।',
      });
      return;
    }

    const { username, displayName, password, confirmPassword, rememberMe = true } = (req.body ||
      {}) as {
      username?: string;
      displayName?: string;
      password?: string;
      confirmPassword?: string;
      rememberMe?: boolean;
    };

    const cleanUsername = validateAdminUsername(username || 'owner');
    if (!cleanUsername || cleanUsername.length < 3 || cleanUsername.length > 32) {
      res.status(400).json({
        ok: false,
        message: 'Admin ID कम से कम 3 अक्षरों की होनी चाहिए (केवल a-z, 0-9, ., _, - मान्य हैं)।',
      });
      return;
    }
    if (!password || password.length < 8 || password.length > 128) {
      res.status(400).json({
        ok: false,
        message: 'Password कम से कम 8 अक्षरों का होना चाहिए।',
      });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({
        ok: false,
        message: 'Password और Confirm Password मेल नहीं खा रहे हैं।',
      });
      return;
    }

    const duplicateUsername = store.admins.find(
      (a) => a.email.toLowerCase() !== OWNER_ADMIN_EMAIL && a.username.toLowerCase() === cleanUsername
    );
    if (duplicateUsername) {
      res.status(409).json({
        ok: false,
        message: 'यह Admin ID पहले से उपयोग में है। कृपया कोई अन्य Admin ID चुनें।',
      });
      return;
    }

    const owner = store.admins.find(
      (a) => a.role === 'owner' || a.email.toLowerCase() === OWNER_ADMIN_EMAIL
    );
    if (!owner) {
      res.status(500).json({ ok: false, message: 'Owner admin record unavailable.' });
      return;
    }

    const nowIso = new Date().toISOString();
    owner.username = cleanUsername;
    if (typeof displayName === 'string' && displayName.trim()) {
      owner.displayName = displayName.trim().slice(0, 80);
    }
    owner.passwordHash = hashPasswordScrypt(password);
    owner.allowFirebasePasswordSync = false;
    owner.passwordChangedAt = nowIso;
    owner.sessionVersion += 1;
    owner.lastLoginAt = nowIso;
    owner.updatedAt = nowIso;
    writeAuthStore(store);

    let customToken: string | undefined;
    if (firebaseAdminReady && firebaseAdminApp && owner.firebaseUid) {
      try {
        await getAuth(firebaseAdminApp).updateUser(owner.firebaseUid, {
          password,
          emailVerified: true,
        });
        customToken = await getAuth(firebaseAdminApp).createCustomToken(owner.firebaseUid, {
          role: 'owner',
          admin: true,
        });
      } catch {
        // non-blocking
      }
    }

    const ttlMs = rememberMe ? 7 * 24 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;
    const sessionJwt = signSessionToken(
      {
        sub: owner.id,
        uid: owner.firebaseUid || OWNER_FIREBASE_UID,
        email: owner.email,
        role: 'owner',
        authMethod: 'password',
        sv: owner.sessionVersion,
        iat: Date.now(),
        exp: Date.now() + ttlMs,
      },
      getEffectiveSessionSecret(store)
    );
    setSessionCookie(res, sessionJwt, req, Boolean(rememberMe));

    res.status(201).json({
      ok: true,
      authenticated: true,
      sessionToken: sessionJwt,
      customToken,
      message: `Admin ID "${owner.username}" और Password सुरक्षित रूप से सेट हो गए हैं।`,
      user: buildPublicUser({
        id: owner.id,
        uid: owner.firebaseUid || OWNER_FIREBASE_UID,
        email: owner.email,
        username: owner.username,
        displayName: owner.displayName,
        role: 'owner',
        authMethod: 'password',
        permissions: getPermissionsForRole('owner'),
      }),
    });
  });

  app.get('/api/auth/session', async (req: Request, res: Response) => {
    const result = await verifyAdminRequestDetailed(req, firebaseCfg);
    if (!result.user) {
      if (result.invalidated) {
        clearSessionCookie(res, req);
      }
      res.json({
        authenticated: false,
        invalidated: Boolean(result.invalidated),
        reason: result.invalidationReason || null,
        passwordChangedAt: result.passwordChangedAt || null,
        user: null,
      });
      return;
    }
    const store = readAuthStore();
    const record = store.admins.find(
      (a) => a.id === result.user!.id || a.email.toLowerCase() === result.user!.email.toLowerCase()
    );
    res.json({
      authenticated: true,
      invalidated: false,
      passwordChangedAt: record?.passwordChangedAt || null,
      user: buildPublicUser(result.user),
    });
  });

  app.post('/api/auth/verify-google', async (req: Request, res: Response) => {
    const { idToken, googleIdToken, rememberMe = true } = (req.body || {}) as {
      idToken?: string;
      googleIdToken?: string;
      rememberMe?: boolean;
    };

    if (!idToken || typeof idToken !== 'string') {
      res.status(400).json({
        authenticated: false,
        errorCode: 'MISSING_TOKEN',
        message: 'Google authentication token missing.',
      });
      return;
    }

    const fbUser = await verifyFirebaseIdToken(idToken, firebaseCfg);
    if (!fbUser) {
      clearSessionCookie(res, req);
      res.status(401).json({
        authenticated: false,
        errorCode: 'INVALID_TOKEN',
        message: 'Google authentication token could not be verified.',
      });
      return;
    }

    const usedGoogle =
      fbUser.signInProvider === 'google.com' || fbUser.providerIds.includes('google.com');
    if (!usedGoogle) {
      clearSessionCookie(res, req);
      res.status(403).json({
        authenticated: false,
        errorCode: 'GOOGLE_PROVIDER_REQUIRED',
        message: 'Access Denied: Invalid Google authentication provider.',
      });
      return;
    }

    const isOwnerIdentity =
      fbUser.uid === OWNER_FIREBASE_UID &&
      fbUser.email.toLowerCase() === OWNER_ADMIN_EMAIL;

    if (!isOwnerIdentity) {
      clearSessionCookie(res, req);
      res.status(403).json({
        authenticated: false,
        errorCode: 'ACCESS_DENIED',
        message:
          'Access Denied: Google Login केवल अधिकृत Owner Admin (सत्यापित UID और Email) के लिए सुरक्षित है। अन्य एडमिन अपने Admin ID/Email और Password से लॉगिन करें।',
      });
      return;
    }

    let googleOAuthVerified = false;
    if (typeof googleIdToken === 'string' && googleIdToken.length > 20) {
      const gInfo = await verifyGoogleOAuthIdToken(
        googleIdToken,
        firebaseCfg as FirebaseConfigFile & { oAuthClientId?: string }
      );
      if (gInfo && gInfo.email === OWNER_ADMIN_EMAIL && gInfo.emailVerified) {
        googleOAuthVerified = true;
      }
    }

    // Require either Firebase emailVerified OR a live Google OAuth sign-in / verified Google OAuth ID token
    const isGoogleVerifiedNow =
      fbUser.emailVerified === true ||
      fbUser.signInProvider === 'google.com' ||
      googleOAuthVerified;

    if (!isGoogleVerifiedNow) {
      clearSessionCookie(res, req);
      res.status(403).json({
        authenticated: false,
        errorCode: 'EMAIL_NOT_VERIFIED',
        message:
          'आपका Firebase ईमेल अभी सत्यापित नहीं है (emailVerified: false)। कृपया "Send Verification Email" पर क्लिक करके सत्यापित करें।',
      });
      return;
    }

    const store = readAuthStore();
    const nowIso = new Date().toISOString();
    let owner = store.admins.find((a) => a.email.toLowerCase() === OWNER_ADMIN_EMAIL);
    if (!owner) {
      owner = {
        id: 'owner_primary',
        firebaseUid: OWNER_FIREBASE_UID,
        username: 'owner',
        email: OWNER_ADMIN_EMAIL,
        displayName: fbUser.displayName || 'Owner Admin',
        role: 'owner',
        isActive: true,
        sessionVersion: 1,
        createdAt: nowIso,
        updatedAt: nowIso,
        lastLoginAt: nowIso,
      };
      store.admins.unshift(owner);
    } else {
      owner.firebaseUid = OWNER_FIREBASE_UID;
      owner.displayName = owner.displayName || fbUser.displayName || 'Owner Admin';
      owner.lastLoginAt = nowIso;
      owner.updatedAt = nowIso;
    }
    writeAuthStore(store);

    const ttlMs = rememberMe ? 7 * 24 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;
    const sessionJwt = signSessionToken(
      {
        sub: owner.id,
        uid: fbUser.uid,
        email: owner.email,
        role: 'owner',
        authMethod: 'google',
        sv: owner.sessionVersion,
        iat: Date.now(),
        exp: Date.now() + ttlMs,
      },
      getEffectiveSessionSecret(store)
    );
    setSessionCookie(res, sessionJwt, req, Boolean(rememberMe));

    res.json({
      authenticated: true,
      firebaseEmailVerified: fbUser.emailVerified,
      sessionToken: sessionJwt,
      user: buildPublicUser({
        id: owner.id,
        uid: fbUser.uid,
        email: owner.email,
        username: owner.username,
        displayName: owner.displayName,
        role: 'owner',
        authMethod: 'google',
        permissions: getPermissionsForRole('owner'),
      }),
    });
  });

  app.post('/api/auth/login', async (req: Request, res: Response) => {
    const { identifier, email, password, rememberMe = true } = (req.body || {}) as {
      identifier?: string;
      email?: string;
      password?: string;
      rememberMe?: boolean;
    };

    const rawIdentifier = (identifier || email || '').trim().toLowerCase();
    if (!rawIdentifier || !password) {
      res.status(400).json({
        authenticated: false,
        errorCode: 'MISSING_CREDENTIALS',
        message: 'कृपया Admin ID / Email और Password दोनों दर्ज करें।',
      });
      return;
    }

    const store = readAuthStore();
    const record = store.admins.find(
      (a) =>
        a.email.toLowerCase() === rawIdentifier ||
        a.username.toLowerCase() === rawIdentifier
    );

    if (!record) {
      res.status(401).json({
        authenticated: false,
        errorCode: 'INVALID_CREDENTIALS',
        message: 'अमान्य Admin ID / ईमेल या पासवर्ड। कृपया पुनः जांचें।',
      });
      return;
    }

    if (!record.isActive) {
      res.status(403).json({
        authenticated: false,
        errorCode: 'ACCOUNT_DISABLED',
        message: 'Access Denied: यह एडमिन खाता निष्क्रिय (Inactive) कर दिया गया है।',
      });
      return;
    }

    let passwordValid = false;
    let firebaseSyncedViaPassword = false;
    let firebaseRejectedPassword = false;

    const isOwnerAccount =
      record.role === 'owner' || record.email.toLowerCase() === OWNER_ADMIN_EMAIL;
    const envOwnerPassword = getEnvOwnerPassword();
    if (isOwnerAccount && envOwnerPassword && timingSafeCompareSecret(password, envOwnerPassword)) {
      passwordValid = true;
    }

    // When a Firebase Password Reset was initiated (or no local hash exists yet), verify Firebase Auth FIRST
    // so the old local passwordHash is immediately rejected once the user completes Firebase reset.
    if (!passwordValid && (record.allowFirebasePasswordSync || !record.passwordHash) && firebaseCfg.apiKey) {
      try {
        const fbResp = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(firebaseCfg.apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: record.email,
              password,
              returnSecureToken: true,
            }),
          }
        );
        if (fbResp.ok) {
          const fbData = (await fbResp.json()) as { localId?: string };
          if (fbData.localId && (!isOwnerAccount || fbData.localId === OWNER_FIREBASE_UID)) {
            passwordValid = true;
            firebaseSyncedViaPassword = true;
            record.firebaseUid = isOwnerAccount ? OWNER_FIREBASE_UID : fbData.localId;
            record.passwordHash = hashPasswordScrypt(password);
            if (record.allowFirebasePasswordSync) {
              record.allowFirebasePasswordSync = false;
              record.passwordChangedAt = new Date().toISOString();
              record.sessionVersion += 1;
            }
          }
        } else {
          const fbErrBody = (await fbResp.json().catch(() => ({}))) as {
            error?: { message?: string };
          };
          const fbErrMsg = fbErrBody?.error?.message || '';
          if (
            fbErrMsg.includes('INVALID_PASSWORD') ||
            fbErrMsg.includes('INVALID_LOGIN_CREDENTIALS') ||
            fbErrMsg.includes('USER_DISABLED') ||
            fbErrMsg.includes('TOO_MANY_ATTEMPTS_TRY_LATER')
          ) {
            firebaseRejectedPassword = true;
          }
        }
      } catch {
        // ignore transient external error and allow local scrypt fallback below
      }
    }

    if (!passwordValid && !firebaseRejectedPassword && record.passwordHash) {
      passwordValid = verifyPasswordScrypt(password, record.passwordHash);
      if (passwordValid && record.allowFirebasePasswordSync) {
        record.allowFirebasePasswordSync = false;
      }
    }

    if (!passwordValid) {
      res.status(401).json({
        authenticated: false,
        errorCode: 'INVALID_CREDENTIALS',
        message:
          record.passwordHash || (isOwnerAccount && envOwnerPassword)
            ? 'अमान्य Admin ID / ईमेल या पासवर्ड। कृपया पुनः जांचें।'
            : 'इस खाते के लिए अभी पासवर्ड सेट नहीं है। कृपया "पहली बार ID व Password सेट करें" विकल्प का उपयोग करें या Google से लॉगिन करें।',
      });
      return;
    }

    // Check if the same password also matches Firebase Auth (so client Firestore SDK can stay signed in too)
    if (!firebaseSyncedViaPassword && firebaseCfg.apiKey) {
      try {
        const fbResp = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(firebaseCfg.apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: record.email,
              password,
              returnSecureToken: false,
            }),
          }
        );
        if (fbResp.ok) {
          firebaseSyncedViaPassword = true;
        }
      } catch {
        // non-blocking
      }
    }

    let customToken: string | undefined;
    if (firebaseAdminReady && firebaseAdminApp && record.firebaseUid) {
      try {
        customToken = await getAuth(firebaseAdminApp).createCustomToken(record.firebaseUid, {
          role: record.role,
          admin: true,
        });
      } catch {
        // non-blocking
      }
    }

    const nowIso = new Date().toISOString();
    record.lastLoginAt = nowIso;
    record.updatedAt = nowIso;
    writeAuthStore(store);

    const effectiveRole: AdminRole =
      record.email.toLowerCase() === OWNER_ADMIN_EMAIL ? 'owner' : 'admin';
    const ttlMs = rememberMe ? 7 * 24 * 60 * 60 * 1000 : 12 * 60 * 60 * 1000;
    const sessionJwt = signSessionToken(
      {
        sub: record.id,
        uid: record.firebaseUid || record.id,
        email: record.email,
        role: effectiveRole,
        authMethod: 'password',
        sv: record.sessionVersion,
        iat: Date.now(),
        exp: Date.now() + ttlMs,
      },
      getEffectiveSessionSecret(store)
    );
    setSessionCookie(res, sessionJwt, req, Boolean(rememberMe));

    res.json({
      authenticated: true,
      sessionToken: sessionJwt,
      customToken,
      firebasePasswordMatch: firebaseSyncedViaPassword,
      user: buildPublicUser({
        id: record.id,
        uid: record.firebaseUid || record.id,
        email: record.email,
        username: record.username,
        displayName: record.displayName,
        role: effectiveRole,
        authMethod: 'password',
        permissions: getPermissionsForRole(effectiveRole),
      }),
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    clearSessionCookie(res, req);
    res.json({ ok: true, message: 'Logged out safely.' });
  });

  app.post('/api/auth/forgot-password', async (req: Request, res: Response) => {
    const { identifier, email } = (req.body || {}) as { identifier?: string; email?: string };
    const rawIdentifier = (identifier || email || '').trim().toLowerCase();
    if (!rawIdentifier) {
      res.status(400).json({ ok: false, message: 'कृपया अपना Admin Email या Admin ID दर्ज करें।' });
      return;
    }

    const store = readAuthStore();
    const record = store.admins.find(
      (a) =>
        a.isActive &&
        (a.email.toLowerCase() === rawIdentifier || a.username.toLowerCase() === rawIdentifier)
    );

    const requestOrigin = `${req.protocol}://${req.get('host')}`;
    const baseUrl = (process.env.APP_URL?.trim() || requestOrigin).replace(/\/$/, '');

    const gmailUser = process.env.GMAIL_USER?.trim();
    const gmailPass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '');

    if (!gmailUser || !gmailPass) {
      if (!record) {
        // Do not enumerate accounts; return generic success response
        res.json({
          ok: true,
          provider: 'firebase',
          message:
            'यदि आपका एडमिन खाता पंजीकृत और सक्रिय है, तो पासवर्ड रीसेट लिंक आपके ईमेल पर भेज दिया गया है।',
        });
        return;
      }

      if (!firebaseCfg.apiKey) {
        res.status(503).json({
          ok: false,
          errorCode: 'RESET_PROVIDER_NOT_CONFIGURED',
          message:
            'पासवर्ड रीसेट सेवा कॉन्फ़िगर नहीं है। कृपया Gmail SMTP या Firebase API Key जांचें।',
        });
        return;
      }

      try {
        const fbResp = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:sendOobCode?key=${encodeURIComponent(firebaseCfg.apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              requestType: 'PASSWORD_RESET',
              email: record.email,
              continueUrl: `${baseUrl}/admin/login`,
            }),
          }
        );
        const fbBody = (await fbResp.json()) as { error?: { message?: string } };
        if (!fbResp.ok) {
          const errMsg = fbBody?.error?.message || 'PASSWORD_RESET_FAILED';
          if (errMsg.includes('EMAIL_NOT_FOUND')) {
            res.status(400).json({
              ok: false,
              errorCode: 'FIREBASE_EMAIL_NOT_LINKED',
              message:
                'इस एडमिन ईमेल पर अभी Firebase Email/Password लॉगिन सक्रिय नहीं है। यदि आप Owner Admin हैं, तो कृपया "Sign in with Google" से लॉगिन करके Admin Security में अपना पासवर्ड सेट करें।',
            });
            return;
          }
          if (errMsg.includes('OPERATION_NOT_ALLOWED')) {
            res.status(503).json({
              ok: false,
              errorCode: 'EMAIL_PASSWORD_PROVIDER_DISABLED',
              message:
                'Firebase Console (Authentication → Sign-in method) में Email/Password लॉगिन अभी सक्षम नहीं है। कृपया इसे सक्षम करें या Gmail SMTP कॉन्फ़िगर करें।',
            });
            return;
          }
          throw new Error(errMsg);
        }

        record.allowFirebasePasswordSync = true;
        record.updatedAt = new Date().toISOString();
        writeAuthStore(store);

        res.json({
          ok: true,
          provider: 'firebase',
          message:
            'आपकी सत्यापित ईमेल पर Firebase Password Reset लिंक भेज दिया गया है। कृपया Inbox (या Spam फ़ोल्डर) जांचें और लिंक खोलकर नया पासवर्ड सेट करें।',
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Firebase password reset delivery failed';
        res.status(500).json({
          ok: false,
          message: `पासवर्ड रीसेट ईमेल भेजने में त्रुटि: ${msg}`,
        });
      }
      return;
    }

    if (!record) {
      // Do not enumerate accounts; return generic success response
      res.json({
        ok: true,
        message:
          'यदि आपका एडमिन खाता पंजीकृत और सक्रिय है, तो पासवर्ड रीसेट लिंक आपके Gmail पर भेज दिया गया है।',
      });
      return;
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    // Immediately invalidate all previous unused reset tokens for this admin
    for (const tokenRec of store.resetTokens) {
      if (tokenRec.adminId === record.id && !tokenRec.usedAt && !tokenRec.invalidatedAt) {
        tokenRec.invalidatedAt = nowIso;
      }
    }

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashResetToken(rawToken);
    const expiresAtIso = new Date(nowMs + RESET_TOKEN_TTL_MS).toISOString();

    store.resetTokens.push({
      id: `rst_${crypto.randomBytes(8).toString('hex')}`,
      tokenHash,
      adminId: record.id,
      email: record.email,
      createdAt: nowIso,
      expiresAt: expiresAtIso,
      usedAt: null,
      invalidatedAt: null,
    });
    writeAuthStore(store);

    const resetUrl = `${baseUrl}/admin/login?resetToken=${encodeURIComponent(rawToken)}`;

    try {
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user: gmailUser, pass: gmailPass },
      });

      await transporter.sendMail({
        from: `"MP SARKARI UPDATE Security" <${gmailUser}>`,
        to: record.email,
        subject: 'MP SARKARI UPDATE – Admin Password Reset Link (15 मिनट मान्य)',
        html: `
          <div style="font-family: 'Segoe UI', Arial, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 12px; overflow: hidden; background: #ffffff;">
            <div style="background: #0b1f3b; color: #ffffff; padding: 20px 24px; border-bottom: 4px solid #fbbf24;">
              <h2 style="margin: 0; font-size: 20px;">MP SARKARI UPDATE – Password Reset</h2>
              <p style="margin: 6px 0 0; font-size: 13px; color: #cbd5e1;">एकल-उपयोग सुरक्षित पासवर्ड रीसेट अनुरोध (Single-Use Reset Link)</p>
            </div>
            <div style="padding: 24px; color: #1e293b; font-size: 14px; line-height: 1.65;">
              <p style="margin: 0 0 12px;">नमस्ते <strong>${escapeHtml(record.displayName || record.email)}</strong>,</p>
              <p style="margin: 0 0 16px;">आपके एडमिन खाते (<code>${escapeHtml(record.email)}</code>) के लिए पासवर्ड रीसेट का अनुरोध प्राप्त हुआ है। नया पासवर्ड सेट करने के लिए नीचे दिए गए बटन पर क्लिक करें:</p>
              <div style="margin: 24px 0; text-align: center;">
                <a href="${escapeHtml(resetUrl)}" style="display: inline-block; background: #1d4ed8; color: #ffffff; text-decoration: none; font-weight: 700; padding: 12px 24px; border-radius: 8px; font-size: 14px;">Set New Password (नया पासवर्ड सेट करें)</a>
              </div>
              <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 8px; padding: 12px 14px; font-size: 12px; color: #92400e;">
                <strong>महत्वपूर्ण सुरक्षा नियम:</strong>
                <ul style="margin: 6px 0 0; padding-left: 18px;">
                  <li>यह लिंक केवल <strong>15 मिनट</strong> के लिए मान्य है और केवल <strong>एक बार (Single-Use)</strong> उपयोग हो सकता है।</li>
                  <li>नया पासवर्ड सेव होते ही यह लिंक और सभी पुराने लिंक अपने आप अमान्य (Invalid) हो जाएंगे।</li>
                </ul>
              </div>
              <p style="margin: 16px 0 0; font-size: 12px; color: #64748b; word-break: break-all;">
                यदि बटन काम न करे, तो यह लिंक कॉपी कर ब्राउज़र में खोलें:<br/>
                <a href="${escapeHtml(resetUrl)}" style="color: #1d4ed8;">${escapeHtml(resetUrl)}</a>
              </p>
            </div>
            <div style="background: #f1f5f9; padding: 12px 24px; font-size: 11px; color: #64748b;">
              यदि आपने यह अनुरोध नहीं किया है, तो कृपया इस ईमेल को अनदेखा करें। आपका पासवर्ड सुरक्षित रहेगा।
            </div>
          </div>
        `,
      });

      res.json({
        ok: true,
        message:
          'आपकी सत्यापित ईमेल पर 15 मिनट के लिए मान्य सुरक्षित Password Reset लिंक भेज दिया गया है।',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'SMTP delivery failed';
      res.status(500).json({
        ok: false,
        message: `पासवर्ड रीसेट ईमेल भेजने में त्रुटि: ${msg}`,
      });
    }
  });

  // Strictly READ-ONLY check so Gmail/antivirus link scanners never burn single-use tokens
  app.get('/api/auth/verify-reset-token', (req: Request, res: Response) => {
    const rawToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    if (!rawToken || rawToken.length < 32) {
      res.status(400).json({
        valid: false,
        reason: 'invalid',
        message: 'अमान्य पासवर्ड रीसेट लिंक (Invalid Reset Link)।',
      });
      return;
    }

    const store = readAuthStore();
    const tokenHash = hashResetToken(rawToken);
    const tokenRec = store.resetTokens.find((t) => t.tokenHash === tokenHash);

    if (!tokenRec) {
      res.status(400).json({
        valid: false,
        reason: 'invalid',
        message: 'यह पासवर्ड रीसेट लिंक अमान्य (Invalid) है या उपलब्ध नहीं है।',
      });
      return;
    }
    if (tokenRec.usedAt) {
      res.status(400).json({
        valid: false,
        reason: 'used',
        message: 'यह पासवर्ड रीसेट लिंक पहले ही उपयोग किया जा चुका है (Already Used)। कृपया नया लिंक अनुरोध करें।',
      });
      return;
    }
    if (tokenRec.invalidatedAt) {
      res.status(400).json({
        valid: false,
        reason: 'superseded',
        message: 'यह पुराना रीसेट लिंक अमान्य (Expired / Invalidated) हो चुका है। कृपया नया लिंक अनुरोध करें।',
      });
      return;
    }
    if (Date.now() > Date.parse(tokenRec.expiresAt)) {
      res.status(400).json({
        valid: false,
        reason: 'expired',
        message: 'यह पासवर्ड रीसेट लिंक समाप्त (Expired) हो चुका है। कृपया नया लिंक अनुरोध करें।',
      });
      return;
    }

    const admin = store.admins.find((a) => a.id === tokenRec.adminId && a.isActive);
    if (!admin) {
      res.status(400).json({
        valid: false,
        reason: 'invalid',
        message: 'एडमिन खाता सक्रिय नहीं है।',
      });
      return;
    }

    const maskedEmail = admin.email.replace(/(^.{2}).*(@.*$)/, '$1***$2');
    res.json({
      valid: true,
      emailMasked: maskedEmail,
      displayName: admin.displayName,
      expiresAt: tokenRec.expiresAt,
    });
  });

  app.post('/api/auth/reset-password', async (req: Request, res: Response) => {
    const { token, newPassword, confirmPassword } = (req.body || {}) as {
      token?: string;
      newPassword?: string;
      confirmPassword?: string;
    };

    const rawToken = typeof token === 'string' ? token.trim() : '';
    if (!rawToken || rawToken.length < 32) {
      res.status(400).json({ ok: false, message: 'अमान्य या अधूरा रीसेट टोकन।' });
      return;
    }
    if (!newPassword || newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({
        ok: false,
        message: 'नया पासवर्ड कम से कम 8 अक्षरों का होना चाहिए।',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({
        ok: false,
        message: 'New Password और Confirm Password मेल नहीं खा रहे हैं।',
      });
      return;
    }

    const store = readAuthStore();
    const tokenHash = hashResetToken(rawToken);
    const tokenRec = store.resetTokens.find((t) => t.tokenHash === tokenHash);

    if (!tokenRec) {
      res.status(400).json({ ok: false, message: 'अमान्य पासवर्ड रीसेट लिंक।' });
      return;
    }
    if (tokenRec.usedAt || tokenRec.invalidatedAt || Date.now() > Date.parse(tokenRec.expiresAt)) {
      res.status(400).json({
        ok: false,
        message: 'यह पासवर्ड रीसेट लिंक समाप्त या पहले ही उपयोग किया जा चुका है (Expired or Already Used)।',
      });
      return;
    }

    const admin = store.admins.find((a) => a.id === tokenRec.adminId && a.isActive);
    if (!admin) {
      res.status(400).json({ ok: false, message: 'एडमिन खाता सक्रिय नहीं है।' });
      return;
    }

    const nowIso = new Date().toISOString();
    admin.passwordHash = hashPasswordScrypt(newPassword);
    admin.allowFirebasePasswordSync = false;
    admin.passwordChangedAt = nowIso;
    admin.sessionVersion += 1;
    admin.updatedAt = nowIso;

    // Mark current token used & invalidate EVERY reset token for this admin immediately
    tokenRec.usedAt = nowIso;
    for (const item of store.resetTokens) {
      if (item.adminId === admin.id && item.id !== tokenRec.id && !item.invalidatedAt) {
        item.invalidatedAt = nowIso;
      }
    }
    writeAuthStore(store);

    // Sync password in Firebase Auth when Admin SDK is configured
    if (firebaseAdminReady && firebaseAdminApp && admin.firebaseUid) {
      try {
        await getAuth(firebaseAdminApp).updateUser(admin.firebaseUid, {
          password: newPassword,
          emailVerified: true,
        });
      } catch (err) {
        console.warn('Could not sync Firebase Auth password via Admin SDK:', err);
      }
    }

    res.json({
      ok: true,
      message:
        'आपका नया पासवर्ड सुरक्षित रूप से सेव हो गया है और पुराना रीसेट लिंक अमान्य कर दिया गया है। अब आप नए पासवर्ड से लॉगिन कर सकते हैं।',
    });
  });

  app.post('/api/auth/sync-firebase-reset', async (req: Request, res: Response) => {
    const { idToken, newPassword } = (req.body || {}) as {
      idToken?: string;
      newPassword?: string;
    };

    if (!idToken || typeof idToken !== 'string' || !newPassword || newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ ok: false, message: 'Invalid password sync payload.' });
      return;
    }

    const fbUser = await verifyFirebaseIdToken(idToken, firebaseCfg);
    if (!fbUser || !fbUser.email || !firebaseCfg.apiKey) {
      res.status(401).json({ ok: false, message: 'Could not verify Firebase reset session.' });
      return;
    }

    // Double-check live Firebase Auth password matches newPassword for this exact UID
    try {
      const verifyPassResp = await fetch(
        `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(firebaseCfg.apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: fbUser.email,
            password: newPassword,
            returnSecureToken: false,
          }),
        }
      );
      if (!verifyPassResp.ok) {
        res.status(401).json({ ok: false, message: 'Firebase password verification failed.' });
        return;
      }
      const verifyBody = (await verifyPassResp.json()) as { localId?: string };
      if (verifyBody.localId && verifyBody.localId !== fbUser.uid) {
        res.status(403).json({ ok: false, message: 'UID mismatch during password sync.' });
        return;
      }
    } catch {
      res.status(502).json({ ok: false, message: 'Could not confirm password with Firebase Auth.' });
      return;
    }

    const store = readAuthStore();
    const record = store.admins.find(
      (a) => a.isActive && a.email.toLowerCase() === fbUser.email.toLowerCase()
    );
    if (!record) {
      res.status(404).json({ ok: false, message: 'Authorized admin record not found.' });
      return;
    }

    const isOwnerAccount =
      record.role === 'owner' || record.email.toLowerCase() === OWNER_ADMIN_EMAIL;
    if (isOwnerAccount && fbUser.uid !== OWNER_FIREBASE_UID) {
      res.status(403).json({ ok: false, message: 'Owner UID mismatch.' });
      return;
    }

    const nowIso = new Date().toISOString();
    record.firebaseUid = isOwnerAccount ? OWNER_FIREBASE_UID : fbUser.uid;
    record.passwordHash = hashPasswordScrypt(newPassword);
    record.allowFirebasePasswordSync = false;
    record.passwordChangedAt = nowIso;
    record.sessionVersion += 1;
    record.updatedAt = nowIso;

    for (const item of store.resetTokens) {
      if (item.adminId === record.id && !item.usedAt && !item.invalidatedAt) {
        item.invalidatedAt = nowIso;
      }
    }
    writeAuthStore(store);
    clearSessionCookie(res, req);

    res.json({
      ok: true,
      message: 'नया पासवर्ड सफलतापूर्वक सिंक हो गया है और पुराना पासवर्ड अमान्य कर दिया गया है।',
    });
  });

  app.post('/api/auth/change-password', requireAdminAuth, async (req: AuthedRequest, res: Response) => {
    const authed = req.adminUser!;
    const { currentPassword, newPassword, confirmPassword } = (req.body || {}) as {
      currentPassword?: string;
      newPassword?: string;
      confirmPassword?: string;
    };

    if (!newPassword || newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ ok: false, message: 'New password must be at least 8 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ ok: false, message: 'New password and confirm password do not match.' });
      return;
    }

    const store = readAuthStore();
    const record = store.admins.find(
      (a) => a.id === authed.id || a.email.toLowerCase() === authed.email.toLowerCase()
    );
    if (!record) {
      res.status(404).json({ ok: false, message: 'Admin record not found.' });
      return;
    }

    // Require currentPassword if user already has a passwordHash AND did not just authenticate via Google
    if (record.passwordHash && authed.authMethod !== 'google') {
      if (!currentPassword || !verifyPasswordScrypt(currentPassword, record.passwordHash)) {
        res.status(401).json({ ok: false, message: 'Current password is incorrect.' });
        return;
      }
    }

    const nowIso = new Date().toISOString();
    record.passwordHash = hashPasswordScrypt(newPassword);
    record.allowFirebasePasswordSync = false;
    record.passwordChangedAt = nowIso;
    record.sessionVersion += 1;
    record.updatedAt = nowIso;

    // Invalidate any dangling password reset tokens
    for (const item of store.resetTokens) {
      if (item.adminId === record.id && !item.usedAt && !item.invalidatedAt) {
        item.invalidatedAt = nowIso;
      }
    }
    writeAuthStore(store);

    if (firebaseAdminReady && firebaseAdminApp && record.firebaseUid) {
      try {
        await getAuth(firebaseAdminApp).updateUser(record.firebaseUid, {
          password: newPassword,
        });
      } catch {
        // non-blocking
      }
    }

    // Refresh cookie with incremented sessionVersion so active user isn't logged out
    const sessionJwt = signSessionToken(
      {
        sub: record.id,
        uid: authed.uid,
        email: record.email,
        role: authed.role,
        authMethod: authed.authMethod,
        sv: record.sessionVersion,
        iat: Date.now(),
        exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
      },
      getEffectiveSessionSecret(store)
    );
    setSessionCookie(res, sessionJwt, req, true);

    res.json({
      ok: true,
      sessionToken: sessionJwt,
      message: 'पासवर्ड सफलतापूर्वक अपडेट और सुरक्षित (Hashed) किया गया।',
    });
  });

  // ==================== OWNER-ONLY ADMIN MANAGEMENT ROUTES ====================

  app.get('/api/auth/admins', requireOwnerAuth, (_req: AuthedRequest, res: Response) => {
    const store = readAuthStore();
    res.json({ admins: store.admins.map(sanitizeStoredAdmin) });
  });

  app.post('/api/auth/admins', requireOwnerAuth, async (req: AuthedRequest, res: Response) => {
    const { username, email, displayName, password } = (req.body || {}) as {
      username?: string;
      email?: string;
      displayName?: string;
      password?: string;
    };

    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanUsername = (username || cleanEmail.split('@')[0] || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '');

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ ok: false, message: 'Valid email address is required.' });
      return;
    }
    if (cleanEmail === OWNER_ADMIN_EMAIL) {
      res.status(400).json({ ok: false, message: 'Owner Admin account already exists.' });
      return;
    }
    if (!cleanUsername || cleanUsername.length < 3) {
      res.status(400).json({ ok: false, message: 'Admin ID / Username must be at least 3 characters.' });
      return;
    }
    if (!password || password.length < 8) {
      res.status(400).json({ ok: false, message: 'Initial password must be at least 8 characters.' });
      return;
    }

    const store = readAuthStore();
    const duplicate = store.admins.find(
      (a) => a.email.toLowerCase() === cleanEmail || a.username.toLowerCase() === cleanUsername
    );
    if (duplicate) {
      res.status(409).json({ ok: false, message: 'An admin with this Email or Admin ID already exists.' });
      return;
    }

    let firebaseUid = '';
    if (firebaseAdminReady && firebaseAdminApp) {
      try {
        const fbUser = await getAuth(firebaseAdminApp).createUser({
          email: cleanEmail,
          password,
          displayName: (displayName || cleanUsername).trim(),
          emailVerified: true,
        });
        firebaseUid = fbUser.uid;
      } catch {
        try {
          const existingFb = await getAuth(firebaseAdminApp).getUserByEmail(cleanEmail);
          firebaseUid = existingFb.uid;
          await getAuth(firebaseAdminApp).updateUser(existingFb.uid, {
            password,
            emailVerified: true,
          });
        } catch {
          // ignore
        }
      }
    } else if (firebaseCfg.apiKey) {
      // Create corresponding Firebase Auth account when possible so Firestore sync can link UID
      try {
        const signUpResp = await fetch(
          `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(firebaseCfg.apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: cleanEmail,
              password,
              returnSecureToken: true,
            }),
          }
        );
        if (signUpResp.ok) {
          const d = (await signUpResp.json()) as { localId?: string };
          firebaseUid = d.localId || '';
        }
      } catch {
        // ignore if email already exists
      }
    }

    const nowIso = new Date().toISOString();
    const newRecord: StoredAdminRecord = {
      id: `adm_${crypto.randomBytes(8).toString('hex')}`,
      firebaseUid: firebaseUid || undefined,
      username: cleanUsername,
      email: cleanEmail,
      displayName: (displayName || cleanUsername).trim(),
      role: 'admin',
      isActive: true,
      passwordHash: hashPasswordScrypt(password),
      sessionVersion: 1,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    store.admins.push(newRecord);
    writeAuthStore(store);

    res.status(201).json({
      ok: true,
      admin: sanitizeStoredAdmin(newRecord),
    });
  });

  app.patch('/api/auth/admins/:id', requireOwnerAuth, async (req: AuthedRequest, res: Response) => {
    const targetId = req.params.id;
    const { isActive, displayName, username, newPassword } = (req.body || {}) as {
      isActive?: boolean;
      displayName?: string;
      username?: string;
      newPassword?: string;
    };

    const store = readAuthStore();
    const record = store.admins.find((a) => a.id === targetId);
    if (!record) {
      res.status(404).json({ ok: false, message: 'Admin account not found.' });
      return;
    }
    if (record.role === 'owner' && isActive === false) {
      res.status(400).json({ ok: false, message: 'Cannot deactivate Owner Admin.' });
      return;
    }

    const nowIso = new Date().toISOString();
    if (typeof username === 'string' && username.trim()) {
      const cleanUsername = validateAdminUsername(username);
      if (cleanUsername.length < 3 || cleanUsername.length > 32) {
        res.status(400).json({ ok: false, message: 'Admin ID must be 3–32 characters (a-z, 0-9, ., _, -).' });
        return;
      }
      const conflict = store.admins.find(
        (a) => a.id !== record.id && a.username.toLowerCase() === cleanUsername
      );
      if (conflict) {
        res.status(409).json({ ok: false, message: 'Another admin already uses this Admin ID.' });
        return;
      }
      record.username = cleanUsername;
    }
    if (typeof isActive === 'boolean') {
      record.isActive = isActive;
      record.sessionVersion += 1;
    }
    if (typeof displayName === 'string' && displayName.trim()) {
      record.displayName = displayName.trim().slice(0, 120);
    }
    if (typeof newPassword === 'string' && newPassword.length > 0) {
      if (newPassword.length < 8 || newPassword.length > 128) {
        res.status(400).json({ ok: false, message: 'Password must be 8–128 characters.' });
        return;
      }
      record.passwordHash = hashPasswordScrypt(newPassword);
      record.allowFirebasePasswordSync = false;
      record.passwordChangedAt = nowIso;
      record.sessionVersion += 1;
      if (firebaseAdminReady && firebaseAdminApp && record.firebaseUid) {
        try {
          await getAuth(firebaseAdminApp).updateUser(record.firebaseUid, { password: newPassword });
        } catch {
          // non-blocking
        }
      }
    }
    record.updatedAt = nowIso;
    writeAuthStore(store);

    res.json({ ok: true, admin: sanitizeStoredAdmin(record) });
  });

  app.delete('/api/auth/admins/:id', requireOwnerAuth, (req: AuthedRequest, res: Response) => {
    const targetId = req.params.id;
    const store = readAuthStore();
    const record = store.admins.find((a) => a.id === targetId);
    if (!record) {
      res.status(404).json({ ok: false, message: 'Admin account not found.' });
      return;
    }
    if (record.role === 'owner' || record.email.toLowerCase() === OWNER_ADMIN_EMAIL) {
      res.status(400).json({ ok: false, message: 'Owner Admin account cannot be deleted.' });
      return;
    }
    store.admins = store.admins.filter((a) => a.id !== targetId);
    store.resetTokens = store.resetTokens.filter((t) => t.adminId !== targetId);
    writeAuthStore(store);
    res.json({ ok: true, deletedId: targetId, firebaseUid: record.firebaseUid || '' });
  });

  let schedulerLastRunAt: string | null = null;
  let schedulerStatusMessage = firebaseAdminReady
    ? 'In-process 30-minute scheduler active (Cloud Scheduler available via /functions)'
    : 'Client-side 30-minute auto-poll active while Admin session is open; deploy /functions for 24x7 Cloud Scheduler';

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      service: 'MP SARKARI UPDATE',
      firebaseAdminConfigured: firebaseAdminReady,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/notifications/scheduler-status', (_req: Request, res: Response) => {
    res.json({
      intervalMinutes: 30,
      firebaseAdminConfigured: firebaseAdminReady,
      lastServerRunAt: schedulerLastRunAt,
      statusMessage: schedulerStatusMessage,
    });
  });

  app.get('/robots.txt', (req: Request, res: Response) => {
    const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
    const lines = [
      'User-agent: *',
      'Allow: /',
      'Disallow: /admin',
      'Disallow: /admin/',
      'Disallow: /api/',
      `Sitemap: ${baseUrl.replace(/\/$/, '')}/sitemap.xml`,
    ];
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.type('text/plain').send(lines.join('\n'));
  });

  app.get('/sitemap.xml', async (req: Request, res: Response) => {
    const baseUrl = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
    const staticRoutes = [
      '/',
      '/tools',
      '/tools/jpg-to-pdf',
      '/tools/pdf-to-jpg',
      '/tools/merge-pdf',
      '/tools/split-pdf',
      '/tools/compress-pdf',
      '/tools/organize-pdf',
      '/tools/image-compress',
      '/tools/photo-resizer',
      '/tools/image-converter',
      '/websites',
      '/search',
      '/about',
      '/contact',
      '/privacy-policy',
      '/disclaimer',
      '/terms',
      '/editorial-policy',
    ];

    const { posts, categories } = await fetchPublishedSlugsFromFirestore(firebaseCfg);
    const today = new Date().toISOString().split('T')[0];

    const urlEntries: string[] = [];
    for (const route of staticRoutes) {
      urlEntries.push(
        `<url><loc>${escapeXml(baseUrl + route)}</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>${route === '/' ? '1.0' : '0.7'}</priority></url>`
      );
    }
    for (const catSlug of categories) {
      urlEntries.push(
        `<url><loc>${escapeXml(`${baseUrl}/category/${catSlug}`)}</loc><lastmod>${today}</lastmod><changefreq>daily</changefreq><priority>0.8</priority></url>`
      );
    }
    for (const post of posts) {
      const lastmod = post.updatedAt ? post.updatedAt.split('T')[0] : today;
      urlEntries.push(
        `<url><loc>${escapeXml(`${baseUrl}/post/${post.slug}`)}</loc><lastmod>${lastmod}</lastmod><changefreq>weekly</changefreq><priority>0.9</priority></url>`
      );
    }

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlEntries.join('\n')}\n</urlset>`;
    res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=600');
    res.type('application/xml').send(xml);
  });

  app.get('/api/notifications/email-status', (_req: Request, res: Response) => {
    const gmailUser = process.env.GMAIL_USER?.trim() || '';
    const gmailPass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '') || '';
    const configured = Boolean(gmailUser && gmailPass);
    const senderMasked = gmailUser ? gmailUser.replace(/(^.).*(@.*$)/, '$1***$2') : null;
    res.json({ configured, senderMasked });
  });

  app.get('/api/notifications/fcm-status', (_req: Request, res: Response) => {
    const vapidConfigured = Boolean(process.env.VITE_FIREBASE_VAPID_KEY?.trim());
    res.json({
      serverAdminConfigured: firebaseAdminReady,
      vapidKeyConfigured: vapidConfigured,
      messagingSenderIdConfigured: Boolean(firebaseCfg.messagingSenderId),
    });
  });

  const handleSendEmail = async (req: AuthedRequest, res: Response) => {
    const gmailUser = process.env.GMAIL_USER?.trim();
    const gmailPass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '');
    const {
      to,
      title,
      department,
      category,
      state,
      govLevel,
      publishDate,
      sourceUrl,
      pdfUrl,
      eventType,
      extraNote,
    } = req.body as {
      to?: string;
      title?: string;
      department?: string;
      category?: string;
      state?: string;
      govLevel?: string;
      publishDate?: string;
      sourceUrl?: string;
      pdfUrl?: string;
      eventType?: 'alert' | 'test' | 'error_alert' | 'daily_summary';
      extraNote?: string;
    };

    if (!gmailUser || !gmailPass) {
      res.json({
        sent: false,
        configured: false,
        message:
          'Gmail SMTP secrets (GMAIL_USER, GMAIL_APP_PASSWORD) are not configured on the server. Add both in AI Studio Settings → Secrets (with a 16-character Google App Password) and restart the server.',
      });
      return;
    }

    if (!to || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim())) {
      res.status(400).json({ sent: false, configured: true, message: 'Valid recipient Gmail address is required.' });
      return;
    }

    const baseUrl = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
    const dashboardUrl = `${baseUrl}/admin/notification-center`;
    const safeType = eventType || 'alert';
    const subjectPrefix =
      safeType === 'test'
        ? '[TEST ALERT]'
        : safeType === 'error_alert'
        ? '[SOURCE ERROR]'
        : safeType === 'daily_summary'
        ? '[DAILY SUMMARY]'
        : '[GOVT NOTIFICATION]';
    const finalTitle = (title || 'Verified Government Notification Update').slice(0, 220);

    try {
      const transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user: gmailUser, pass: gmailPass },
      });

      await transporter.sendMail({
        from: `"MP SARKARI UPDATE Alerts" <${gmailUser}>`,
        to: to.trim(),
        subject: `${subjectPrefix} ${finalTitle}`,
        html: buildEmailHtml({
          eventType: safeType,
          title: finalTitle,
          department: department || 'Official Government Source',
          category: category || 'Department Notices',
          state: state || 'All India',
          govLevel: govLevel || 'Central',
          publishDate: publishDate || new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
          officialUrl: sourceUrl && isSafeExternalHttpUrl(sourceUrl) ? sourceUrl : dashboardUrl,
          pdfUrl: pdfUrl && isSafeExternalHttpUrl(pdfUrl) ? pdfUrl : undefined,
          dashboardUrl,
          extraNote,
        }),
      });

      res.json({
        sent: true,
        configured: true,
        subject: `${subjectPrefix} ${finalTitle}`,
        message: `Email dispatched to ${to.trim()}.`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'SMTP delivery failed';
      res.status(500).json({ sent: false, configured: true, message });
    }
  };

  app.post('/api/notifications/send-email', requireAdminAuth, handleSendEmail);
  app.post('/api/notifications/test-email', requireAdminAuth, (req: AuthedRequest, res: Response) => {
    req.body = {
      ...req.body,
      eventType: 'test',
      title: req.body?.title || 'Test Gmail Notification from MP SARKARI UPDATE Notification Center',
      department: 'MP SARKARI UPDATE System Verification',
      category: 'Important Government Circulars',
      state: 'All India',
      govLevel: 'Central',
    };
    void handleSendEmail(req, res);
  });

  const handleSendPush = async (req: AuthedRequest, res: Response) => {
    const { tokens, title, body, url } = req.body as {
      tokens?: string[];
      title?: string;
      body?: string;
      url?: string;
    };

    if (!firebaseAdminReady || !firebaseAdminApp) {
      res.json({
        sent: false,
        configured: false,
        successCount: 0,
        failureCount: 0,
        invalidTokens: [],
        message:
          'Firebase Admin SDK is not initialized on the server (set FIREBASE_SERVICE_ACCOUNT_JSON to enable FCM multicast dispatch).',
      });
      return;
    }

    const validTokens = (tokens || []).filter((t) => typeof t === 'string' && t.trim().length >= 10).slice(0, 100);
    if (validTokens.length === 0) {
      res.status(400).json({
        sent: false,
        configured: true,
        successCount: 0,
        failureCount: 0,
        invalidTokens: [],
        message: 'No active FCM device subscription tokens provided.',
      });
      return;
    }

    const baseUrl = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
    const linkUrl = url || `${baseUrl}/admin/notification-center`;

    try {
      const response = await getMessaging(firebaseAdminApp).sendEachForMulticast({
        tokens: validTokens,
        notification: {
          title: (title || 'MP SARKARI UPDATE Alert').slice(0, 140),
          body: (body || 'New official government notification detected.').slice(0, 240),
        },
        webpush: {
          fcmOptions: {
            link: linkUrl,
          },
        },
        data: {
          url: linkUrl,
        },
      });

      const invalidTokens: string[] = [];
      response.responses.forEach((resp, idx) => {
        if (!resp.success) {
          const code = resp.error?.code || '';
          if (
            code.includes('registration-token-not-registered') ||
            code.includes('invalid-registration-token')
          ) {
            invalidTokens.push(validTokens[idx]);
          }
        }
      });

      res.json({
        sent: response.successCount > 0,
        configured: true,
        successCount: response.successCount,
        failureCount: response.failureCount,
        invalidTokens,
        message: `Push sent to ${response.successCount}/${validTokens.length} registered device(s).`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'FCM multicast send failed';
      res.status(500).json({
        sent: false,
        configured: true,
        successCount: 0,
        failureCount: validTokens.length,
        invalidTokens: [],
        message,
      });
    }
  };

  app.post('/api/notifications/send-push', requireAdminAuth, handleSendPush);
  app.post('/api/notifications/test-push', requireAdminAuth, (req: AuthedRequest, res: Response) => {
    req.body = {
      ...req.body,
      title: 'Test Alert – MP SARKARI UPDATE',
      body: 'Mobile browser push notification is connected for All India Government Notification Center.',
    };
    void handleSendPush(req, res);
  });

  async function checkSingleSource(
    src: SourceCheckInput,
    nowIso: string
  ): Promise<{ outcome: CheckedSourceOutcome; items: CheckedNotificationResult[] }> {
    const startMs = Date.now();
    const sourceName = src.departmentName || src.name || 'Official Source';
    const officialUrl = (src.officialUrl || src.url || '').trim();
    const feedUrl = (src.rssFeedUrl || src.feedUrl || '').trim();
    const apiEndpoint = (src.apiEndpoint || '').trim();
    const govLevel: 'Central' | 'State' = src.govLevel === 'State' ? 'State' : 'Central';
    const state = src.state || 'All India';
    const category = src.category || 'Department Notices';
    const extracted: CheckedNotificationResult[] = [];

    if (src.sourceType === 'manual') {
      return {
        items: [],
        outcome: {
          sourceId: src.id,
          sourceName,
          status: 'manual',
          connectionStatus: 'manual',
          itemsFound: 0,
          errorMessage: 'Manual Source — verify directly on official portal or configure RSS/API/Sitemap/HTML URL',
          durationMs: Date.now() - startMs,
          checkedAt: nowIso,
        },
      };
    }

    if (src.sourceType === 'rss' && !feedUrl) {
      return {
        items: [],
        outcome: {
          sourceId: src.id,
          sourceName,
          status: 'needs_config',
          connectionStatus: 'needs_config',
          itemsFound: 0,
          errorMessage: 'Needs Configuration: RSS Feed URL is not specified',
          durationMs: Date.now() - startMs,
          checkedAt: nowIso,
        },
      };
    }

    if (src.sourceType === 'api' && !apiEndpoint && !officialUrl) {
      return {
        items: [],
        outcome: {
          sourceId: src.id,
          sourceName,
          status: 'needs_config',
          connectionStatus: 'needs_config',
          itemsFound: 0,
          errorMessage: 'Needs Configuration: Official API Endpoint URL is not specified',
          durationMs: Date.now() - startMs,
          checkedAt: nowIso,
        },
      };
    }

    let fetchTarget = officialUrl;
    if (src.sourceType === 'rss') fetchTarget = feedUrl;
    else if (src.sourceType === 'api') fetchTarget = apiEndpoint || officialUrl;
    else if (src.sourceType === 'sitemap') {
      if (feedUrl) fetchTarget = feedUrl;
      else if (officialUrl && isSafeExternalHttpUrl(officialUrl)) {
        fetchTarget = `${new URL(officialUrl).origin}/sitemap.xml`;
      }
    } else if (src.sourceType === 'html') {
      fetchTarget = apiEndpoint || feedUrl || officialUrl;
    }

    if (!fetchTarget || !isSafeExternalHttpUrl(fetchTarget)) {
      return {
        items: [],
        outcome: {
          sourceId: src.id,
          sourceName,
          status: 'needs_config',
          connectionStatus: 'needs_config',
          itemsFound: 0,
          errorMessage: 'Needs Configuration: Invalid or non-HTTP(S) official URL',
          durationMs: Date.now() - startMs,
          checkedAt: nowIso,
        },
      };
    }

    const robotsCheck = await checkRobotsAllowed(fetchTarget);
    if (!robotsCheck.allowed) {
      return {
        items: [],
        outcome: {
          sourceId: src.id,
          sourceName,
          status: 'unsupported',
          connectionStatus: 'unsupported',
          itemsFound: 0,
          errorMessage: `Unsupported RSS/API (${robotsCheck.reason || 'robots.txt restricted'})`,
          durationMs: Date.now() - startMs,
          checkedAt: nowIso,
        },
      };
    }

    // 1. RSS / Atom Strategy
    if (src.sourceType === 'rss') {
      try {
        const { status, text } = await fetchTextWithTimeout(
          fetchTarget,
          9500,
          'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5'
        );
        if (status === 403 || status === 406 || status === 429) {
          return {
            items: [],
            outcome: {
              sourceId: src.id,
              sourceName,
              status: 'blocked',
              connectionStatus: 'blocked',
              itemsFound: 0,
              errorMessage: `Blocked (HTTP ${status}) — Official firewall or WAF denied RSS access`,
              durationMs: Date.now() - startMs,
              checkedAt: nowIso,
            },
          };
        }
        if (status < 200 || status >= 400) {
          return {
            items: [],
            outcome: {
              sourceId: src.id,
              sourceName,
              status: 'error',
              connectionStatus: 'failed',
              itemsFound: 0,
              errorMessage: `HTTP ${status} while fetching official RSS feed`,
              durationMs: Date.now() - startMs,
              checkedAt: nowIso,
            },
          };
        }
        if (!/<(?:rss|feed|rdf:RDF)\b/i.test(text)) {
          return {
            items: [],
            outcome: {
              sourceId: src.id,
              sourceName,
              status: 'unsupported',
              connectionStatus: 'unsupported',
              itemsFound: 0,
              errorMessage: 'Unsupported RSS/API: Endpoint returned HTML or non-RSS payload',
              durationMs: Date.now() - startMs,
              checkedAt: nowIso,
            },
          };
        }
        const feed = await rssParser.parseString(text);
        const items = (feed.items || []).slice(0, 12);
        for (const item of items) {
          const title = stripHtml(item.title || '');
          const rawLink = decodeHtmlEntities((item.link || officialUrl).trim());
          if (!title || !isSafeExternalHttpUrl(rawLink)) continue;
          const canonical = canonicalizeUrl(rawLink);
          const pdfUrl = extractPdfUrl(item);
          const publishDate = item.isoDate || item.pubDate || nowIso;
          extracted.push({
            uniqueId: computeUniqueId(src.id, canonical, title),
            sourceId: src.id,
            department: sourceName.slice(0, 175),
            govLevel,
            state,
            category,
            title: title.slice(0, 340),
            description: stripHtml(item.contentSnippet || item.content || item.summary || ''),
            sourceUrl: canonical.slice(0, 950),
            pdfUrl: pdfUrl && isSafeExternalHttpUrl(pdfUrl) ? pdfUrl : '',
            publishDate: String(publishDate).slice(0, 58),
            detectedAt: nowIso,
            verificationMethod: 'rss',
          });
        }
        return {
          items: extracted,
          outcome: {
            sourceId: src.id,
            sourceName,
            status: 'success',
            connectionStatus: 'connected',
            itemsFound: extracted.length,
            errorMessage: '',
            durationMs: Date.now() - startMs,
            checkedAt: nowIso,
          },
        };
      } catch (err) {
        const net = classifyNetworkFailure(err);
        return {
          items: [],
          outcome: {
            sourceId: src.id,
            sourceName,
            status: net.isBlocked ? 'blocked' : 'error',
            connectionStatus: net.isBlocked ? 'blocked' : 'failed',
            itemsFound: 0,
            errorMessage: net.message,
            durationMs: Date.now() - startMs,
            checkedAt: nowIso,
          },
        };
      }
    }

    // 2. JSON API Strategy (supports standard arrays, { data }, { items }, { results }, SSC notice-boards)
    if (src.sourceType === 'api') {
      try {
        const { status, contentType, text } = await fetchTextWithTimeout(
          fetchTarget,
          9500,
          'application/json, text/plain;q=0.5'
        );
        if (status === 403 || status === 406 || status === 429) {
          return {
            items: [],
            outcome: {
              sourceId: src.id,
              sourceName,
              status: 'blocked',
              connectionStatus: 'blocked',
              itemsFound: 0,
              errorMessage: `Blocked (HTTP ${status}) — Official firewall or WAF denied API access`,
              durationMs: Date.now() - startMs,
              checkedAt: nowIso,
            },
          };
        }
        if (status < 200 || status >= 400) {
          return {
            items: [],
            outcome: {
              sourceId: src.id,
              sourceName,
              status: 'error',
              connectionStatus: 'failed',
              itemsFound: 0,
              errorMessage: `HTTP ${status} from official API endpoint`,
              durationMs: Date.now() - startMs,
              checkedAt: nowIso,
            },
          };
        }
        if (!contentType.includes('application/json') && !text.trim().startsWith('{') && !text.trim().startsWith('[')) {
          return {
            items: [],
            outcome: {
              sourceId: src.id,
              sourceName,
              status: 'unsupported',
              connectionStatus: 'unsupported',
              itemsFound: 0,
              errorMessage: `Unsupported RSS/API: Received ${contentType || 'non-JSON'} instead of JSON`,
              durationMs: Date.now() - startMs,
              checkedAt: nowIso,
            },
          };
        }

        const jsonData = JSON.parse(text) as unknown;
        let rows: unknown[] = [];
        if (Array.isArray(jsonData)) {
          rows = jsonData.slice(0, 12);
        } else if (jsonData && typeof jsonData === 'object') {
          const obj = jsonData as Record<string, unknown>;
          if (obj.statusCode && String(obj.statusCode) !== '200' && obj.error) {
            return {
              items: [],
              outcome: {
                sourceId: src.id,
                sourceName,
                status: 'error',
                connectionStatus: 'failed',
                itemsFound: 0,
                errorMessage: `API Error (${obj.statusCode}): ${String(obj.error)}`.slice(0, 260),
                durationMs: Date.now() - startMs,
                checkedAt: nowIso,
              },
            };
          }
          if (Array.isArray(obj.data)) rows = obj.data.slice(0, 12);
          else if (Array.isArray(obj.items)) rows = obj.items.slice(0, 12);
          else if (Array.isArray(obj.results)) rows = obj.results.slice(0, 12);
        }

        for (const row of rows) {
          if (!row || typeof row !== 'object') continue;
          const rec = row as Record<string, unknown>;
          const title = stripHtml(
            String(rec.headline || rec.title || rec.name || rec.subject || '').trim()
          );
          const candidateUrl = String(rec.redirectUrl || rec.url || rec.link || '').trim();
          let resolvedUrl = officialUrl;
          if (candidateUrl) {
            try {
              resolvedUrl = new URL(candidateUrl, officialUrl).toString();
            } catch {
              resolvedUrl = officialUrl;
            }
          }
          if (!title || !isSafeExternalHttpUrl(resolvedUrl)) continue;
          const canonical = canonicalizeUrl(resolvedUrl);

          let pdfUrl = '';
          const pdfDirect = String(rec.pdfUrl || rec.pdf || rec.file_url || '').trim();
          if (pdfDirect && isSafeExternalHttpUrl(pdfDirect)) {
            pdfUrl = pdfDirect;
          }
          const attachments = Array.isArray(rec.attachments) ? rec.attachments : [];
          const attNames = attachments
            .map((a) => (a && typeof a === 'object' ? String((a as Record<string, unknown>).fileName || '') : ''))
            .filter(Boolean);

          extracted.push({
            uniqueId: computeUniqueId(src.id, canonical, title),
            sourceId: src.id,
            department: sourceName.slice(0, 175),
            govLevel,
            state,
            category,
            title: title.slice(0, 340),
            description: stripHtml(
              String(
                rec.description ||
                  rec.summary ||
                  (attNames.length ? `Official Document: ${attNames.join(', ')}` : '')
              )
            ),
            sourceUrl: canonical.slice(0, 950),
            pdfUrl: pdfUrl.slice(0, 950),
            publishDate: String(rec.createdAt || rec.publishDate || rec.date || nowIso).slice(0, 58),
            detectedAt: nowIso,
            verificationMethod: 'api',
          });
        }

        return {
          items: extracted,
          outcome: {
            sourceId: src.id,
            sourceName,
            status: 'success',
            connectionStatus: 'connected',
            itemsFound: extracted.length,
            errorMessage: '',
            durationMs: Date.now() - startMs,
            checkedAt: nowIso,
          },
        };
      } catch (err) {
        const net = classifyNetworkFailure(err);
        return {
          items: [],
          outcome: {
            sourceId: src.id,
            sourceName,
            status: net.isBlocked ? 'blocked' : 'error',
            connectionStatus: net.isBlocked ? 'blocked' : 'failed',
            itemsFound: 0,
            errorMessage: net.message,
            durationMs: Date.now() - startMs,
            checkedAt: nowIso,
          },
        };
      }
    }

    // 3. XML Sitemap Strategy
    if (src.sourceType === 'sitemap') {
      try {
        const { status, text } = await fetchTextWithTimeout(
          fetchTarget,
          9500,
          'application/xml, text/xml;q=0.9, */*;q=0.5'
        );
        if (status === 403 || status === 406 || status === 429) {
          return {
            items: [],
            outcome: {
              sourceId: src.id,
              sourceName,
              status: 'blocked',
              connectionStatus: 'blocked',
              itemsFound: 0,
              errorMessage: `Blocked (HTTP ${status}) fetching sitemap XML`,
              durationMs: Date.now() - startMs,
              checkedAt: nowIso,
            },
          };
        }
        if (status < 200 || status >= 400) {
          return {
            items: [],
            outcome: {
              sourceId: src.id,
              sourceName,
              status: 'error',
              connectionStatus: 'failed',
              itemsFound: 0,
              errorMessage: `HTTP ${status} fetching sitemap XML`,
              durationMs: Date.now() - startMs,
              checkedAt: nowIso,
            },
          };
        }

        let xmlText = text;
        if (!/<(?:urlset|sitemapindex)\b/i.test(xmlText)) {
          return {
            items: [],
            outcome: {
              sourceId: src.id,
              sourceName,
              status: 'unsupported',
              connectionStatus: 'unsupported',
              itemsFound: 0,
              errorMessage: 'Unsupported RSS/API: Portal did not expose a valid XML sitemap',
              durationMs: Date.now() - startMs,
              checkedAt: nowIso,
            },
          };
        }

        // If sitemapindex, fetch first child sitemap once
        if (/<sitemapindex\b/i.test(xmlText)) {
          const childLocMatch = xmlText.match(/<sitemap>[\s\S]*?<loc>\s*([^<\s]+)\s*<\/loc>/i);
          if (childLocMatch && isSafeExternalHttpUrl(childLocMatch[1])) {
            const childRes = await fetchTextWithTimeout(childLocMatch[1], 6000, 'application/xml, text/xml');
            if (childRes.status >= 200 && childRes.status < 400 && /<urlset\b/i.test(childRes.text)) {
              xmlText = childRes.text;
            }
          }
        }

        const urlBlocks = [...xmlText.matchAll(/<url>([\s\S]*?)<\/url>/gi)].map((m) => {
          const loc = m[1].match(/<loc>\s*([^<\s]+)\s*<\/loc>/i)?.[1]?.trim() || '';
          const lastmod = m[1].match(/<lastmod>\s*([^<\s]+)\s*<\/lastmod>/i)?.[1]?.trim() || '';
          return { loc: decodeHtmlEntities(loc), lastmod };
        });

        const prioritized = urlBlocks
          .filter((b) => isSafeExternalHttpUrl(b.loc))
          .filter((b) => {
            try {
              const p = new URL(b.loc).pathname;
              return p !== '/' && p.length > 3;
            } catch {
              return false;
            }
          })
          .sort((a, b) => {
            const score = (u: string) =>
              /scheme|notif|circular|order|recruit|exam|admit|result|scholar|document|release|news|update|act/i.test(u)
                ? 1
                : 0;
            return score(b.loc) - score(a.loc) || (b.lastmod || '').localeCompare(a.lastmod || '');
          })
          .slice(0, 10);

        for (const entry of prioritized) {
          const canonical = canonicalizeUrl(entry.loc);
          const readable = slugToReadableTitle(canonical);
          const title = `${readable} — ${sourceName.split('(')[0].trim()}`.slice(0, 340);
          extracted.push({
            uniqueId: computeUniqueId(src.id, canonical, title),
            sourceId: src.id,
            department: sourceName.slice(0, 175),
            govLevel,
            state,
            category,
            title,
            description: `Official page indexed via XML sitemap (${canonical}).`,
            sourceUrl: canonical.slice(0, 950),
            pdfUrl: /\.pdf(\?|$)/i.test(canonical) ? canonical.slice(0, 950) : '',
            publishDate: (entry.lastmod || nowIso).slice(0, 58),
            detectedAt: nowIso,
            verificationMethod: 'sitemap',
          });
        }

        return {
          items: extracted,
          outcome: {
            sourceId: src.id,
            sourceName,
            status: 'success',
            connectionStatus: 'connected',
            itemsFound: extracted.length,
            errorMessage: '',
            durationMs: Date.now() - startMs,
            checkedAt: nowIso,
          },
        };
      } catch (err) {
        const net = classifyNetworkFailure(err);
        return {
          items: [],
          outcome: {
            sourceId: src.id,
            sourceName,
            status: net.isBlocked ? 'blocked' : 'error',
            connectionStatus: net.isBlocked ? 'blocked' : 'failed',
            itemsFound: 0,
            errorMessage: net.message,
            durationMs: Date.now() - startMs,
            checkedAt: nowIso,
          },
        };
      }
    }

    // 4. Permitted Public HTML / Notice Extractor Strategy
    try {
      const { status, text } = await fetchTextWithTimeout(
        fetchTarget,
        9500,
        'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      );

      if (status === 403 || status === 406 || status === 429) {
        return {
          items: [],
          outcome: {
            sourceId: src.id,
            sourceName,
            status: 'blocked',
            connectionStatus: 'blocked',
            itemsFound: 0,
            errorMessage: `Blocked (HTTP ${status}) — Official firewall / CloudFront WAF denied automated server request`,
            durationMs: Date.now() - startMs,
            checkedAt: nowIso,
          },
        };
      }

      if (status === 404 || status === 410) {
        return {
          items: [],
          outcome: {
            sourceId: src.id,
            sourceName,
            status: 'error',
            connectionStatus: 'failed',
            itemsFound: 0,
            errorMessage: `HTTP ${status} — Official portal endpoint returned Not Found`,
            durationMs: Date.now() - startMs,
            checkedAt: nowIso,
          },
        };
      }

      if (status < 200 || status >= 400) {
        return {
          items: [],
          outcome: {
            sourceId: src.id,
            sourceName,
            status: 'error',
            connectionStatus: 'failed',
            itemsFound: 0,
            errorMessage: `HTTP ${status} from official portal`,
            durationMs: Date.now() - startMs,
            checkedAt: nowIso,
          },
        };
      }

      if (
        text.length < 3000 &&
        /<title>\s*(?:Error|Access Denied|Blocked|403 Forbidden)\s*<\/title>|This page can['’]t be displayed|Incident ID is:|Access Denied|Attention Required! \| Cloudflare/i.test(
          text
        )
      ) {
        return {
          items: [],
          outcome: {
            sourceId: src.id,
            sourceName,
            status: 'blocked',
            connectionStatus: 'blocked',
            itemsFound: 0,
            errorMessage: 'Blocked by Portal Firewall / WAF ("This page can\'t be displayed" / Access Denied)',
            durationMs: Date.now() - startMs,
            checkedAt: nowIso,
          },
        };
      }

      const seenLinks = new Set<string>();
      const pushHtmlNotice = (rawTitle: string, rawHref: string, dateHint = '', explicitPdf = '') => {
        if (extracted.length >= 12) return;
        let cleanTitle = stripHtml(decodeHtmlEntities(rawTitle));
        if (!cleanTitle || cleanTitle.length < 6) return;
        if (cleanTitle.includes('{{') || cleanTitle.includes('}}') || /histats\.com|document\.write/i.test(cleanTitle)) {
          return;
        }
        if (
          /^(?:rate card|business policy(?:\s*\d+)?|amendment in discount structure.*|new advertisement policy|advertise on en.*|e-?subscription|e-employment news subscription|print employment news subscription|buy books.*|click here to become.*|privacy policy|terms\s*&?\s*condition.*|copyright policy|hyperlink policy|feedback\/grievance|digilocker policy|circulars|tender notices?|tenders notices?|exam calendar|recruitment results(?:\s*&\s*archive)?|exam dashboard|recruitment advertisements|press notes|explore more categories|more about digilocker|view more|read more\.{0,3}|see all|view all|more(?:\s*>+)?)$/i.test(
            cleanTitle
          )
        ) {
          return;
        }
        if (/^(?:↗\s*)?(?:view more|read more|see all|view all|more\s*>{1,})$/i.test(cleanTitle)) {
          return;
        }
        let absUrl = '';
        try {
          absUrl = new URL(decodeHtmlEntities(rawHref), fetchTarget).toString();
        } catch {
          return;
        }
        if (!isSafeExternalHttpUrl(absUrl)) return;
        const canonical = canonicalizeUrl(absUrl);

        // If anchor text is generic (e.g. "English (1 MB)", "View Policy", "Download", "Corrigendum") on a PDF, enrich with filename
        if (
          /\.pdf(\?|$)/i.test(canonical) &&
          (/^(?:english|hindi|view|download|click here|pdf|corrigendum|biodata|notice|circular)(?:\s*\([^)]+\))?$/i.test(
            cleanTitle
          ) ||
            /^click here to view/i.test(cleanTitle))
        ) {
          const derived = slugToReadableTitle(canonical).replace(/\+/g, ' ');
          if (derived && derived.length > 6 && !/^download$/i.test(derived)) {
            cleanTitle = `${derived} (${cleanTitle})`.slice(0, 340);
          }
        }

        const dedupKey = `${canonical.toLowerCase()}::${cleanTitle.toLowerCase()}`;
        if (seenLinks.has(dedupKey)) return;
        seenLinks.add(dedupKey);

        let pdfUrl = '';
        if (explicitPdf) {
          try {
            const pAbs = new URL(decodeHtmlEntities(explicitPdf), fetchTarget).toString();
            if (isSafeExternalHttpUrl(pAbs)) pdfUrl = pAbs;
          } catch {
            // ignore
          }
        } else if (/\.pdf(\?|$)/i.test(canonical)) {
          pdfUrl = canonical;
        }

        extracted.push({
          uniqueId: computeUniqueId(src.id, canonical, cleanTitle),
          sourceId: src.id,
          department: sourceName.slice(0, 175),
          govLevel,
          state,
          category,
          title: cleanTitle.slice(0, 340),
          description: `Verified notice extracted from official portal (${fetchTarget}).`,
          sourceUrl: canonical.slice(0, 950),
          pdfUrl: pdfUrl.slice(0, 950),
          publishDate: (dateHint || nowIso).slice(0, 58),
          detectedAt: nowIso,
          verificationMethod: 'html',
        });
      };

      // A. Next.js / Escaped JSON Section Data (e.g., India Post ordersandnotices & newsandupdates)
      const normalizedJsonStream = text.replace(/\\"/g, '"').replace(/\\\\\//g, '/');
      const indiaPostMatches = normalizedJsonStream.matchAll(
        /"title"\s*:\s*"([^"]{6,220})"\s*,\s*"category"\s*:\s*"([^"]{1,80})"\s*,\s*"date"\s*:\s*"([^"]{4,40})"[^}]{0,220}?"url"\s*:\s*"([^"]+)"/g
      );
      for (const m of indiaPostMatches) {
        const docUrl = m[4].trim();
        pushHtmlNotice(`${m[1].trim()} (${m[2].trim()})`, docUrl, m[3].trim(), docUrl);
      }

      // B. Escaped JSON PDF Notice Objects (e.g., UIDAI notifications/circulars)
      const uidaiMatches = normalizedJsonStream.matchAll(
        /"name"\s*:\s*"([^"]{6,260})"[^{}]{0,260}?"file_url"\s*:\s*"(https?:\/\/[^"]+\.pdf[^"]*)"[^{}]{0,220}?"updated_date"\s*:\s*"([^"]{4,40})"/g
      );
      for (const m of uidaiMatches) {
        pushHtmlNotice(m[1].trim(), m[2].trim(), m[3].trim(), m[2].trim());
      }

      // B2. Paired Heading + PDF Cards (e.g., MyGov circulars where PDF URL uses a hash filename)
      const headingPdfMatches = text.matchAll(
        /<(?:h[1-6]|div|p|td|span)[^>]*>([^<]{8,180})<\/(?:h[1-6]|div|p|td|span)>[\s\S]{0,300}?href=["']([^"']+\.pdf[^"']*)["']/gi
      );
      for (const m of headingPdfMatches) {
        if (extracted.length >= 12) break;
        const headingText = stripHtml(decodeHtmlEntities(m[1] || ''));
        const pdfHref = (m[2] || '').trim();
        if (
          headingText.length >= 8 &&
          !headingText.includes('{{') &&
          !/^(?:circulars|notices|download|view policy|pdf)$/i.test(headingText)
        ) {
          pushHtmlNotice(headingText, pdfHref, '', pdfHref);
        }
      }

      // C. Public HTML Anchors for PDFs or Notice/Order/Circular/Recruitment Links
      const anchorMatches = text.matchAll(/<a[^>]+href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi);
      for (const m of anchorMatches) {
        if (extracted.length >= 12) break;
        const href = (m[1] || '').trim();
        if (!href || href.startsWith('#') || /^javascript:/i.test(href) || /^mailto:/i.test(href)) {
          continue;
        }
        const anchorText = stripHtml(decodeHtmlEntities(m[2] || ''));
        const isPdf = /\.pdf(\?|$|\/)/i.test(href);
        if (
          !anchorText ||
          (!isPdf && anchorText.length < 7) ||
          anchorText.includes('{{') ||
          anchorText.includes('}}') ||
          /<img\b/i.test(m[2] || '') ||
          /^(home|about|contact|login|skip to|feedback|menu|search|read more\.{0,3}|view more|see all|more\s*>+)$/i.test(
            anchorText
          ) ||
          (!isPdf && /^(english|hindi)$/i.test(anchorText))
        ) {
          continue;
        }
        const isNoticeHrefOrText =
          /notice|notification|order|circular|recruit|vacancy|exam|admit|result|scholar|scheme|release|gazette|memorandum|press|advisory|corrigendum|empanelment|advt|crp-|अधिसूचना|आदेश|भर्ती|परिपत्र|योजना|छात्रवृत्ति|प्रोत्साहन|पाठ्य\s*पुस्तक/i.test(
            `${anchorText} ${href}`
          );
        if (isPdf || isNoticeHrefOrText) {
          pushHtmlNotice(anchorText, href);
        }
      }

      if (extracted.length > 0) {
        return {
          items: extracted,
          outcome: {
            sourceId: src.id,
            sourceName,
            status: 'success',
            connectionStatus: 'connected',
            itemsFound: extracted.length,
            errorMessage: '',
            durationMs: Date.now() - startMs,
            checkedAt: nowIso,
          },
        };
      }

      // Distinguish dynamic JS SPA / no public feed vs valid static page
      const plainText = stripHtml(
        text.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ')
      );
      const isSpaShell =
        /<app-root|ng-app=|ng-version=|id=["']root["']|window\.__NUXT__/i.test(text) || plainText.length < 500;

      return {
        items: [],
        outcome: {
          sourceId: src.id,
          sourceName,
          status: 'unsupported',
          connectionStatus: 'unsupported',
          itemsFound: 0,
          errorMessage: isSpaShell
            ? 'Unsupported RSS/API — Dynamic JS/SPA portal without public RSS, JSON API, or static notices'
            : 'Unsupported RSS/API — No RSS/API feed or extractable public notice links found on page',
          durationMs: Date.now() - startMs,
          checkedAt: nowIso,
        },
      };
    } catch (err) {
      const net = classifyNetworkFailure(err);
      return {
        items: [],
        outcome: {
          sourceId: src.id,
          sourceName,
          status: net.isBlocked ? 'blocked' : 'error',
          connectionStatus: net.isBlocked ? 'blocked' : 'failed',
          itemsFound: 0,
          errorMessage: net.message,
          durationMs: Date.now() - startMs,
          checkedAt: nowIso,
        },
      };
    }
  }

  const handleTestSingleSource = async (req: AuthedRequest, res: Response) => {
    const { source } = req.body as { source?: SourceCheckInput };
    if (!source || !source.id) {
      res.status(400).json({ error: 'Valid source payload required.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const { outcome, items } = await checkSingleSource(source, nowIso);
    res.json({
      outcome,
      notifications: items,
      checkedAt: nowIso,
      checkedBy: req.adminUser?.email || 'system',
    });
  };

  const handleRefreshSources = async (req: AuthedRequest, res: Response) => {
    const { sources } = req.body as { sources?: SourceCheckInput[] };
    if (!Array.isArray(sources) || sources.length === 0) {
      res.status(400).json({ error: 'No enabled sources provided.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const batch = sources.slice(0, 40);
    const results = await runWithConcurrency(batch, 3, (src) => checkSingleSource(src, nowIso));

    const notifications: CheckedNotificationResult[] = [];
    const outcomes: CheckedSourceOutcome[] = [];
    for (const r of results) {
      outcomes.push(r.outcome);
      notifications.push(...r.items);
    }

    schedulerLastRunAt = nowIso;
    res.json({
      notifications,
      outcomes,
      checkedAt: nowIso,
      checkedBy: req.adminUser?.email || 'system',
    });
  };

  app.post('/api/notifications/test-source', requireAdminAuth, handleTestSingleSource);
  app.post('/api/notifications/refresh-all', requireAdminAuth, handleRefreshSources);
  app.post('/api/notifications/check-sources', requireAdminAuth, handleRefreshSources);

  // 30-minute background tick tracker
  setInterval(() => {
    schedulerLastRunAt = new Date().toISOString();
    schedulerStatusMessage = firebaseAdminReady
      ? `30-min scheduler active (last tick: ${schedulerLastRunAt})`
      : `30-min interval heartbeat at ${schedulerLastRunAt} (Admin auto-poll & Cloud Scheduler ready)`;
  }, AUTO_CHECK_INTERVAL_MS);

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        ws: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(ROOT_DIR, 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.endsWith('/index.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (normalized.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (normalized.includes('/src/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=604800');
          }
        },
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.on('error', (err) => {
    console.error('HTTP server error:', err);
  });

  httpServer.listen(PORT, HOST, () => {
    console.log(`MP SARKARI UPDATE server running at http://${HOST}:${PORT}`);
  });
}

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);
});

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
