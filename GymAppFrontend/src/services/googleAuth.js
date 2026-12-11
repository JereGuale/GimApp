import * as WebBrowser from 'expo-web-browser';
import * as AuthSession from 'expo-auth-session';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import { API_URL, authGoogle } from './api';
import { GOOGLE_WEB_CLIENT_ID } from '../../.env.js';

const MOBILE_STATE_PREFIX = 'mobile_redirect:';

function checkMobileRedirectOnWeb() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    const hash = window.location.hash ? window.location.hash.substring(1) : '';
    const search = window.location.search ? window.location.search.substring(1) : '';
    const hashParams = new URLSearchParams(hash);
    const searchParams = new URLSearchParams(search);
    const state = hashParams.get('state') || searchParams.get('state') || '';
    if (!state.startsWith(MOBILE_STATE_PREFIX)) return false;

    const parts = state.split(':');
    const candidate = parts.slice(2).join(':');
    if (!/^(gymapp|exp):\/\/[a-zA-Z0-9._\-/:]*$/i.test(candidate)) return false;

    const suffix = hash ? `#${hash}` : (search ? `?${search}` : '');
    window.location.replace(`${candidate}${suffix}`);
    return true;
  } catch {
    return false;
  }
}

if (!checkMobileRedirectOnWeb()) {
  WebBrowser.maybeCompleteAuthSession();
}

// Client ID de Google Web por defecto (público para flujo OAuth)
const DEFAULT_GOOGLE_CLIENT_ID = '1084206665583-d1rukiunhp4aomvnnpe1re99t2r0ob7k.apps.googleusercontent.com';
const PRODUCTION_CALLBACK_URL = 'https://gimapp.onrender.com/api/auth/google/callback';

const resolvedWebClientId =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
  GOOGLE_WEB_CLIENT_ID ||
  DEFAULT_GOOGLE_CLIENT_ID;

const dedicatedAndroidClientId =
  process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID &&
  process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID !== resolvedWebClientId
    ? process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID
    : null;

const dedicatedIosClientId =
  process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID &&
  process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID !== resolvedWebClientId
    ? process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID
    : null;

// Configuration for Google OAuth
export const GOOGLE_CONFIG = {
  webClientId: resolvedWebClientId,
  androidClientId: dedicatedAndroidClientId || resolvedWebClientId,
  iosClientId: dedicatedIosClientId || resolvedWebClientId,
};

function getNativeHttpsCallbackUrl() {
  if (process.env.EXPO_PUBLIC_GOOGLE_REDIRECT_URI) {
    return process.env.EXPO_PUBLIC_GOOGLE_REDIRECT_URI;
  }
  // Google OAuth rechaza IPs privadas/LAN (http://192.168.x.x); usar HTTPS en producción.
  if (typeof API_URL === 'string' && API_URL.startsWith('https://')) {
    return `${API_URL.replace(/\/+$/, '')}/auth/google/callback`;
  }
  return PRODUCTION_CALLBACK_URL;
}

function toBase64Url(base64) {
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function createPkcePair() {
  const bytes = await Crypto.getRandomBytesAsync(32);
  const verifier = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const digestBase64 = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    verifier,
    { encoding: Crypto.CryptoEncoding.BASE64 }
  );
  return {
    codeVerifier: verifier,
    codeChallenge: toBase64Url(digestBase64),
  };
}

function getReversedClientScheme(clientId) {
  const prefix = clientId.replace(/\.apps\.googleusercontent\.com$/i, '');
  return `com.googleusercontent.apps.${prefix}:/oauthredirect`;
}

/**
 * Executes Google Sign-in flow.
 * Supports Web (popup/redirect), APK with Web Client ID (HTTPS callback bridge),
 * and native Android/iOS Client IDs (Authorization Code + PKCE).
 * Sends token or verified info to backend /api/auth/google.
 */
export const performGoogleSignIn = async () => {
  try {
    const isWeb = Platform.OS === 'web';
    const nativeDedicatedClientId = Platform.select({
      android: dedicatedAndroidClientId,
      ios: dedicatedIosClientId,
      default: null,
    });

    const useNativePkce = !isWeb && Boolean(nativeDedicatedClientId);
    const clientId = useNativePkce ? nativeDedicatedClientId : GOOGLE_CONFIG.webClientId;

    if (!clientId) {
      throw new Error('GOOGLE_CONFIG_MISSING');
    }

    const randomNonce = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

    let appReturnUri;
    let oauthRedirectUri;
    let expectedState = null;
    let pkce = null;
    let authUrl;

    if (isWeb) {
      appReturnUri = AuthSession.makeRedirectUri({
        scheme: 'gymapp',
        preferLocalhost: true,
      });
      oauthRedirectUri = appReturnUri;
      authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
        `client_id=${encodeURIComponent(clientId)}` +
        `&redirect_uri=${encodeURIComponent(oauthRedirectUri)}` +
        `&response_type=token%20id_token` +
        `&scope=${encodeURIComponent('openid email profile')}` +
        `&nonce=${encodeURIComponent(randomNonce)}`;
    } else if (useNativePkce) {
      // Flujo nativo oficial para Android/iOS Client ID (Authorization Code + PKCE)
      pkce = await createPkcePair();
      appReturnUri = getReversedClientScheme(clientId);
      oauthRedirectUri = appReturnUri;
      expectedState = randomNonce;
      authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
        `client_id=${encodeURIComponent(clientId)}` +
        `&redirect_uri=${encodeURIComponent(oauthRedirectUri)}` +
        `&response_type=code` +
        `&scope=${encodeURIComponent('openid email profile')}` +
        `&code_challenge=${encodeURIComponent(pkce.codeChallenge)}` +
        `&code_challenge_method=S256` +
        `&state=${encodeURIComponent(expectedState)}` +
        `&prompt=select_account`;
    } else {
      // En APK con Web Client ID, Google prohíbe esquemas personalizados (gymapp://) como redirect_uri.
      // Redirigimos mediante el puente HTTPS del backend hacia gymapp://auth/google.
      appReturnUri = AuthSession.makeRedirectUri({
        scheme: 'gymapp',
        path: 'auth/google',
      });
      oauthRedirectUri = getNativeHttpsCallbackUrl();
      expectedState = `${MOBILE_STATE_PREFIX}${randomNonce}:${appReturnUri}`;
      authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
        `client_id=${encodeURIComponent(clientId)}` +
        `&redirect_uri=${encodeURIComponent(oauthRedirectUri)}` +
        `&response_type=token%20id_token` +
        `&scope=${encodeURIComponent('openid email profile')}` +
        `&nonce=${encodeURIComponent(randomNonce)}` +
        `&state=${encodeURIComponent(expectedState)}` +
        `&prompt=select_account`;
    }

    const result = await WebBrowser.openAuthSessionAsync(authUrl, appReturnUri);

    if (result.type === 'success' && result.url) {
      // Extraer parámetros hash (#access_token=... o #id_token=...) o query (?code=...)
      const hashPart = result.url.split('#')[1] || '';
      const queryPart = result.url.split('#')[0].split('?')[1] || '';
      const params = new URLSearchParams(hashPart || queryPart);

      if (params.get('error')) {
        const errorDesc = params.get('error_description') || params.get('error');
        throw new Error(`Google OAuth error: ${errorDesc}`);
      }

      const returnedState = params.get('state');
      if (expectedState && returnedState && returnedState !== expectedState) {
        throw new Error('La sesión de Google no pudo verificarse (state inválido).');
      }

      let idToken = params.get('id_token');
      let accessToken = params.get('access_token');
      const authCode = params.get('code');

      if (authCode && pkce) {
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: clientId,
            code: authCode,
            code_verifier: pkce.codeVerifier,
            grant_type: 'authorization_code',
            redirect_uri: oauthRedirectUri,
          }).toString(),
        });
        const tokenData = await tokenRes.json().catch(() => ({}));
        if (!tokenRes.ok) {
          throw new Error(tokenData.error_description || tokenData.error || 'No se pudo intercambiar el código de Google.');
        }
        idToken = tokenData.id_token || idToken;
        accessToken = tokenData.access_token || accessToken;
      }

      if (!idToken && !accessToken) {
        throw new Error('Google no devolvió token. Verifica que el redirect_uri esté autorizado en Google Cloud Console.');
      }

      let userInfo = null;
      if (accessToken) {
        try {
          const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
            headers: { Authorization: `Bearer ${accessToken}` },
          });
          if (userRes.ok) {
            userInfo = await userRes.json();
          }
        } catch (e) {
          console.warn('Error fetching Google userinfo:', e);
        }
      }

      const payload = {
        id_token: idToken,
        access_token: accessToken,
        google_id: userInfo?.sub,
        email: userInfo?.email,
        name: userInfo?.name,
        photo: userInfo?.picture,
      };

      const backendResponse = await authGoogle(payload);
      return backendResponse;
    } else if (result.type === 'cancel' || result.type === 'dismiss') {
      return null;
    } else {
      throw new Error('No se completó la autenticación con Google');
    }
  } catch (error) {
    if (error.message === 'GOOGLE_CONFIG_MISSING') {
      throw error;
    }
    console.error('Google Sign-in Error:', error);
    throw error;
  }
};
