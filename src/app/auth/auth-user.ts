import type { User } from 'firebase/auth';

export interface AuthUser {
  readonly uid: string;
  readonly email: string | null;
  readonly emailVerified: boolean;
  readonly displayName: string | null;
  readonly photoURL: string | null;
  readonly providerIds: readonly string[];
}

export type AuthStatus = 'loading' | 'signed-out' | 'signed-in';

export function providerIdsOf(user: Pick<User, 'providerData'>): string[] {
  return (user.providerData ?? [])
    .map((provider) => provider.providerId)
    .filter((providerId): providerId is string => typeof providerId === 'string');
}

export function toAuthUser(user: User): AuthUser {
  return {
    uid: user.uid,
    email: user.email ?? null,
    emailVerified: user.emailVerified,
    displayName: user.displayName ?? null,
    photoURL: user.photoURL ?? null,
    providerIds: providerIdsOf(user),
  };
}
