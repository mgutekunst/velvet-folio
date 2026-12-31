import { describe, expect, it } from 'vitest';
import { mapAuthError } from './auth-errors';

describe('mapAuthError', () => {
  const expected: Record<string, string> = {
    'auth/invalid-email': 'invalidEmail',
    'auth/missing-email': 'emailRequired',
    'auth/missing-password': 'passwordRequired',
    'auth/weak-password': 'weakPassword',
    'auth/invalid-credential': 'invalidCredentials',
    'auth/wrong-password': 'invalidCredentials',
    'auth/user-not-found': 'invalidCredentials',
    'auth/invalid-login-credentials': 'invalidCredentials',
    'auth/email-already-in-use': 'emailAlreadyInUse',
    'auth/account-exists-with-different-credential': 'linkedOtherProvider',
    'auth/credential-already-in-use': 'linkedOtherProvider',
    'auth/provider-already-linked': 'providerAlreadyLinked',
    'auth/too-many-requests': 'tooManyRequests',
    'auth/network-request-failed': 'network',
    'auth/requires-recent-login': 'requiresRecentLogin',
    'auth/operation-not-allowed': 'operationNotAllowed',
    'auth/unauthorized-domain': 'unauthorizedDomain',
    'auth/user-disabled': 'userDisabled',
    'auth/popup-closed-by-user': 'popupClosed',
    'auth/cancelled-popup-request': 'popupClosed',
    'auth/popup-blocked': 'popupClosed',
    'auth/redirect-cancelled-by-user': 'popupClosed',
  };

  for (const [code, key] of Object.entries(expected)) {
    it(`maps ${code} to ${key}`, () => {
      expect(mapAuthError({ code })).toBe(key);
      expect(mapAuthError(Object.assign(new Error('firebase'), { code }))).toBe(key);
    });
  }

  it('falls back to generic for unknown, missing, or malformed errors', () => {
    expect(mapAuthError({ code: 'auth/something-new' })).toBe('generic');
    expect(mapAuthError({})).toBe('generic');
    expect(mapAuthError(null)).toBe('generic');
    expect(mapAuthError(undefined)).toBe('generic');
    expect(mapAuthError('auth/invalid-email')).toBe('generic');
    expect(mapAuthError({ code: 42 })).toBe('generic');
    expect(mapAuthError({ code: 'toString' })).toBe('generic');
  });
});
