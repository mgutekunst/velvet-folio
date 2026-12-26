export type AuthErrorKey =
  | 'emailRequired'
  | 'invalidEmail'
  | 'passwordRequired'
  | 'weakPassword'
  | 'invalidCredentials'
  | 'emailAlreadyInUse'
  | 'linkedOtherProvider'
  | 'providerAlreadyLinked'
  | 'tooManyRequests'
  | 'network'
  | 'requiresRecentLogin'
  | 'operationNotAllowed'
  | 'unauthorizedDomain'
  | 'userDisabled'
  | 'popupClosed'
  | 'notSignedIn'
  | 'deleteFailed'
  | 'generic';

export type AuthResult = { ok: true } | { ok: false; error: AuthErrorKey };

const ERROR_CODES = new Map<string, AuthErrorKey>([
  ['auth/invalid-email', 'invalidEmail'],
  ['auth/missing-email', 'emailRequired'],
  ['auth/missing-password', 'passwordRequired'],
  ['auth/weak-password', 'weakPassword'],
  ['auth/invalid-credential', 'invalidCredentials'],
  ['auth/wrong-password', 'invalidCredentials'],
  ['auth/user-not-found', 'invalidCredentials'],
  ['auth/invalid-login-credentials', 'invalidCredentials'],
  ['auth/email-already-in-use', 'emailAlreadyInUse'],
  ['auth/account-exists-with-different-credential', 'linkedOtherProvider'],
  ['auth/credential-already-in-use', 'linkedOtherProvider'],
  ['auth/provider-already-linked', 'providerAlreadyLinked'],
  ['auth/too-many-requests', 'tooManyRequests'],
  ['auth/network-request-failed', 'network'],
  ['auth/requires-recent-login', 'requiresRecentLogin'],
  ['auth/operation-not-allowed', 'operationNotAllowed'],
  ['auth/unauthorized-domain', 'unauthorizedDomain'],
  ['auth/user-disabled', 'userDisabled'],
  ['auth/popup-closed-by-user', 'popupClosed'],
  ['auth/cancelled-popup-request', 'popupClosed'],
  ['auth/popup-blocked', 'popupClosed'],
  ['auth/redirect-cancelled-by-user', 'popupClosed'],
]);

export function authErrorCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return undefined;
  }
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
}

export function mapAuthError(error: unknown): AuthErrorKey {
  const code = authErrorCode(error);
  return (code ? ERROR_CODES.get(code) : undefined) ?? 'generic';
}
