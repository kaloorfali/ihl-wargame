// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import {
    consumePostAuthRedirect,
    DEFAULT_POST_AUTH_REDIRECT,
    getAuthCallbackIntent,
    mapAuthErrorMessage,
    POST_AUTH_REDIRECT_KEY,
    readPostAuthRedirect,
    sanitizeAppPath,
    sanitizePostAuthRedirectPath,
    storePostAuthRedirect,
} from './authFlow';

describe('sanitizeAppPath', () => {
    it('keeps safe app-relative paths', () => {
        expect(sanitizeAppPath('/sandbox')).toBe('/sandbox');
        expect(sanitizeAppPath('/sandbox?tab=auth')).toBe('/sandbox?tab=auth');
    });

    it('falls back for unsafe paths', () => {
        expect(sanitizeAppPath('https://example.com')).toBe(DEFAULT_POST_AUTH_REDIRECT);
        expect(sanitizeAppPath('//example.com')).toBe(DEFAULT_POST_AUTH_REDIRECT);
        expect(sanitizeAppPath('/%2F%2Fevil.com')).toBe(DEFAULT_POST_AUTH_REDIRECT);
    });

    it.each([
        '/\t/evil.example',
        '/\n/evil.example',
        '/\r/evil.example',
        '/\t\\evil.example',
        '/%09/evil.example',
        '/%0a/evil.example',
        '/\u0000/evil.example',
        '/.//evil.example',
        '/x/..//evil.example',
        '/\\evil.example',
        '\t//evil.example',
    ])('does not let %j lead to another site', (path) => {
        expect(sanitizeAppPath(path)).toBe(DEFAULT_POST_AUTH_REDIRECT);
    });

    it('keeps an address inside the query', () => {
        const path = '/mcp/authorize?redirect_uri=https%3A%2F%2Fclient.example%2Fcallback&state=a%2Fb#top';
        expect(sanitizeAppPath(path)).toBe(path);
    });
});

describe('post-auth redirect storage', () => {
    afterEach(() => {
        window.sessionStorage.removeItem(POST_AUTH_REDIRECT_KEY);
    });

    it('stores and reads safe redirects', () => {
        storePostAuthRedirect('/sandbox');
        expect(readPostAuthRedirect()).toBe('/sandbox');
    });

    it('falls back when the redirect points back to auth routes', () => {
        expect(sanitizePostAuthRedirectPath('/auth')).toBe(DEFAULT_POST_AUTH_REDIRECT);
        expect(sanitizePostAuthRedirectPath('/auth/callback?code=abc')).toBe(DEFAULT_POST_AUTH_REDIRECT);
        expect(sanitizePostAuthRedirectPath('/auth/verify?next=%2Fsandbox')).toBe(DEFAULT_POST_AUTH_REDIRECT);
    });

    it('consumes stored redirects and clears them', () => {
        storePostAuthRedirect('/sandbox');

        expect(consumePostAuthRedirect()).toBe('/sandbox');
        expect(readPostAuthRedirect()).toBeNull();
    });

    it('falls back when consumed without a stored redirect', () => {
        expect(consumePostAuthRedirect()).toBe(DEFAULT_POST_AUTH_REDIRECT);
    });
});

describe('getAuthCallbackIntent', () => {
    it('detects URL errors', () => {
        expect(getAuthCallbackIntent('?error=access_denied', '')).toEqual({
            kind: 'error',
            message: 'access_denied',
        });
    });

    it('detects password recovery callbacks', () => {
        expect(getAuthCallbackIntent('?type=recovery', '#access_token=test')).toEqual({
            kind: 'recovery',
            code: null,
        });
    });

    it('returns standard callback intent with auth code', () => {
        expect(getAuthCallbackIntent('?code=abc123', '')).toEqual({
            kind: 'standard',
            code: 'abc123',
        });
    });
});

describe('mapAuthErrorMessage', () => {
    it('maps common Supabase auth errors to clearer UI copy', () => {
        expect(mapAuthErrorMessage('Invalid login credentials')).toBe('Email or password is incorrect.');
        expect(mapAuthErrorMessage('Email not confirmed')).toBe('Verify your email before signing in.');
        expect(mapAuthErrorMessage('Auth session missing!')).toBe('This link is invalid or has expired. Request a new one and try again.');
    });

    it('preserves unknown messages', () => {
        expect(mapAuthErrorMessage('Something custom happened')).toBe('Something custom happened');
    });
});
