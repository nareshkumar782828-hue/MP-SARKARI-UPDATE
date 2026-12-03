import {createRoot} from 'react-dom/client';
import {initializeAppCheck, ReCaptchaV3Provider} from 'firebase/app-check';
import firebaseConfig from '../firebase-applet-config.json';
import {app, isPlaceholderAppCheckKey, updateAppCheckStatus} from './firebase';
import App from './App.tsx';
import './index.css';

const debugTokenEnv = (import.meta.env.VITE_FIREBASE_APP_CHECK_DEBUG_TOKEN || '').trim();
const normalizedDebugEnv = debugTokenEnv.toLowerCase();
const isLocalDevHost =
  typeof window !== 'undefined' &&
  import.meta.env.DEV &&
  (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

const debugModeEnabled =
  typeof window !== 'undefined' &&
  normalizedDebugEnv !== 'false' &&
  (normalizedDebugEnv === 'true' ||
    (debugTokenEnv.length > 0 && !isPlaceholderAppCheckKey(debugTokenEnv)) ||
    isLocalDevHost);

const rawSiteKey = (
  import.meta.env.VITE_FIREBASE_APP_CHECK_SITE_KEY ||
  firebaseConfig.recaptchaSiteKey ||
  ''
).trim();
const appCheckSiteKey = isPlaceholderAppCheckKey(rawSiteKey) ? '' : rawSiteKey;

if (typeof window !== 'undefined' && appCheckSiteKey) {
  try {
    if (debugModeEnabled) {
      const debugValue =
        debugTokenEnv && normalizedDebugEnv !== 'true' && !isPlaceholderAppCheckKey(debugTokenEnv)
          ? debugTokenEnv
          : true;
      (
        self as unknown as {
          FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean | string;
        }
      ).FIREBASE_APPCHECK_DEBUG_TOKEN = debugValue;
    }

    const instance = initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(appCheckSiteKey),
      isTokenAutoRefreshEnabled: true,
    });

    updateAppCheckStatus({
      instance,
      configured: true,
      active: true,
      debugMode: debugModeEnabled,
      provider: debugModeEnabled ? 'reCAPTCHA v3 (Debug/Test Mode)' : 'reCAPTCHA v3',
      error: '',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    updateAppCheckStatus({
      instance: null,
      configured: true,
      active: false,
      debugMode: debugModeEnabled,
      provider: 'reCAPTCHA v3 (Initialization Skipped)',
      error: message,
    });
    console.warn('Firebase App Check initialization skipped:', message);
  }
} else {
  updateAppCheckStatus({
    instance: null,
    configured: false,
    active: false,
    debugMode: debugModeEnabled,
    provider: 'Placeholder / Not configured (VITE_FIREBASE_APP_CHECK_SITE_KEY)',
    error: '',
  });
}

createRoot(document.getElementById('root')!).render(<App />);
