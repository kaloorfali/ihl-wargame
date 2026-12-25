import { safeSessionStorage } from './browserGuards';

export const DEFAULT_POST_AUTH_REDIRECT = '/sandbox';
export const POST_AUTH_REDIRECT_KEY = 'ihl-post-auth-redirect';

export type AuthCallbackIntent =
  | { kind: 'error'; message: string }
  | { kind: 'recovery'; code: string | null }
  | { kind: 'standard'; code: string | null };

// Browsers drop tabs and line breaks inside an address, so "/<tab>/host" opens another site.
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f]/;
const OWN_ORIGIN = 'http://app.invalid';

/** Returns a path within this app, or the fallback when the given path could lead anywhere else. */
export function sanitizeAppPath(
  path: string,
  fallback: string = DEFAULT_POST_AUTH_REDIRECT
): string {
  if (!path) return fallback;

  const trimmed = path.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return fallback;
  }

  const normalized = trimmed.replace(/\\/g, '/');

  try {
    const decoded = decodeURIComponent(normalized);
    if (decoded.startsWith('//') || decoded.includes('\\') || CONTROL_CHARACTERS.test(decoded)) {
      return fallback;
    }

    // The browser has the last word on where the path leads.
    const resolved = new URL(normalized, OWN_ORIGIN);
    if (resolved.origin !== OWN_ORIGIN || resolved.pathname.startsWith('//')) {
      return fallback;
    }
  } catch {
    return fallback;
  }

  return normalized;
}

export function sanitizePostAuthRedirectPath(
  path: string,
  fallback: string = DEFAULT_POST_AUTH_REDIRECT
): string {
  const safePath = sanitizeAppPath(path, fallback);
  const pathname = safePath.split(/[?#]/, 1)[0];

  if (pathname === '/auth' || pathname.startsWith('/auth/')) {
    return fallback;
  }

  return safePath;
}

export function storePostAuthRedirect(path: string): void {
  safeSessionStorage.setItem(
    POST_AUTH_REDIRECT_KEY,
    sanitizePostAuthRedirectPath(path, DEFAULT_POST_AUTH_REDIRECT)
  );
}

export function readPostAuthRedirect(): string | null {
  const stored = safeSessionStorage.getItem(POST_AUTH_REDIRECT_KEY);
  if (!stored) return null;
  return sanitizePostAuthRedirectPath(stored, DEFAULT_POST_AUTH_REDIRECT);
}

export function consumePostAuthRedirect(): string {
  const nextPath = readPostAuthRedirect() || DEFAULT_POST_AUTH_REDIRECT;
  safeSessionStorage.removeItem(POST_AUTH_REDIRECT_KEY);
  return nextPath;
}

export function getAuthCallbackIntent(
  search: string,
  hash: string
): AuthCallbackIntent {
  const params = new URLSearchParams(search);
  const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);

  const urlError = params.get('error') || hashParams.get('error');
  const errorDescription =
    params.get('error_description') || hashParams.get('error_description');

  if (urlError) {
    return {
      kind: 'error',
      message: mapAuthErrorMessage(errorDescription || urlError),
    };
  }

  const isRecovery =
    params.get('type') === 'recovery' || hashParams.get('type') === 'recovery';
  const code = params.get('code');

  if (isRecovery) {
    return { kind: 'recovery', code };
  }

  return { kind: 'standard', code };
}

export function mapAuthErrorMessage(message: string | null | undefined): string {
  if (!message) {
    return 'Authentication failed. Please try again.';
  }

  const normalized = message.toLowerCase();

  if (normalized.includes('invalid login credentials')) {
    return 'Email or password is incorrect.';
  }

  if (normalized.includes('email not confirmed')) {
    return 'Verify your email before signing in.';
  }

  if (
    normalized.includes('auth session missing') ||
    normalized.includes('invalid or expired') ||
    normalized.includes('expired')
  ) {
    return 'This link is invalid or has expired. Request a new one and try again.';
  }

  if (normalized.includes('rate limit')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }

  if (normalized.includes('password should be at least')) {
    return 'Password must be at least 6 characters.';
  }

  return message;
}
