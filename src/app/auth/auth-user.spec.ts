import type { User } from 'firebase/auth';
import { describe, expect, it } from 'vitest';
import { providerIdsOf, toAuthUser } from './auth-user';

function fakeUser(overrides: Record<string, unknown> = {}): User {
  return {
    uid: 'reader-1',
    email: null,
    emailVerified: false,
    displayName: null,
    photoURL: null,
    providerData: [],
    ...overrides,
  } as unknown as User;
}

describe('toAuthUser', () => {
  it('maps Firebase user fields and provider ids', () => {
    const user = fakeUser({
      email: 'reader@example.com',
      emailVerified: true,
      displayName: 'Nele',
      photoURL: 'https://example.com/avatar.jpg',
      providerData: [{ providerId: 'google.com' }, { providerId: 'password' }],
    });

    expect(toAuthUser(user)).toEqual({
      uid: 'reader-1',
      email: 'reader@example.com',
      emailVerified: true,
      displayName: 'Nele',
      photoURL: 'https://example.com/avatar.jpg',
      providerIds: ['google.com', 'password'],
    });
  });

  it('normalizes missing optional profile fields to null and ignores malformed provider entries', () => {
    const user = fakeUser({
      email: undefined,
      displayName: undefined,
      photoURL: undefined,
      providerData: [{ providerId: 'google.com' }, { providerId: undefined }],
    });

    expect(toAuthUser(user)).toEqual({
      uid: 'reader-1',
      email: null,
      emailVerified: false,
      displayName: null,
      photoURL: null,
      providerIds: ['google.com'],
    });
    expect(providerIdsOf(fakeUser({ providerData: undefined }))).toEqual([]);
  });
});
