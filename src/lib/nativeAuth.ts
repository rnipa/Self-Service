/**
 * Native Android Google Sign-In bridge for Capacitor APK builds.
 * Uses @capgo/capacitor-social-login (Android Credential Manager) installed in CI,
 * returning a Google idToken that signs directly into Firebase Auth with zero popups
 * and zero external browser redirects.
 */
import firebaseConfig from '../../firebase-applet-config.json';

interface SocialLoginPluginLike {
  initialize(options: {
    google?: {
      webClientId: string;
      mode?: 'online' | 'offline';
    };
  }): Promise<void>;
  login(options: {
    provider: 'google';
    options: {
      scopes?: string[];
    };
  }): Promise<{
    provider: 'google';
    result?: {
      responseType?: string;
      idToken?: string | null;
    };
  }>;
  logout(options: { provider: 'google' }): Promise<void>;
}

let initialized = false;

function getNativeSocialLogin(): SocialLoginPluginLike | null {
  if (typeof window === 'undefined') return null;
  const cap = (
    window as unknown as {
      Capacitor?: {
        isNativePlatform?: () => boolean;
        Plugins?: { SocialLogin?: SocialLoginPluginLike };
      };
    }
  ).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return cap.Plugins?.SocialLogin || null;
}

export function isNativeCapacitorApk(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(
    (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
  );
}

export function hasNativeGoogleLogin(): boolean {
  return Boolean(getNativeSocialLogin());
}

export async function nativeGoogleSignInForIdToken(): Promise<string> {
  const plugin = getNativeSocialLogin();
  if (!plugin) {
    throw new Error('NATIVE_GOOGLE_PLUGIN_UNAVAILABLE');
  }

  const webClientId = firebaseConfig.oAuthClientId;
  if (!webClientId) {
    throw new Error('MISSING_OAUTH_CLIENT_ID');
  }

  if (!initialized) {
    await plugin.initialize({
      google: {
        webClientId,
        mode: 'online',
      },
    });
    initialized = true;
  }

  const response = await plugin.login({
    provider: 'google',
    options: {
      scopes: ['email', 'profile'],
    },
  });

  const idToken = response?.result?.idToken;
  if (!idToken) {
    throw new Error('NATIVE_GOOGLE_NO_ID_TOKEN');
  }
  return idToken;
}

export async function nativeGoogleSignOut(): Promise<void> {
  const plugin = getNativeSocialLogin();
  if (!plugin) return;
  try {
    await plugin.logout({ provider: 'google' });
  } catch {
    // Ignore logout errors if no active native Google session
  }
}
