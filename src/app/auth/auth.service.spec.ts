import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const firebase = vi.hoisted(() => {
  class GoogleAuthProvider {}
  const EmailAuthProvider = {
    credential: vi.fn((email: string, password: string) => ({ email, password })),
  };
  return {
    onAuthStateChanged: vi.fn(),
    getRedirectResult: vi.fn(),
    signInWithEmailAndPassword: vi.fn(),
    createUserWithEmailAndPassword: vi.fn(),
    updateProfile: vi.fn(),
    sendEmailVerification: vi.fn(),
    signInWithRedirect: vi.fn(),
    linkWithRedirect: vi.fn(),
    linkWithCredential: vi.fn(),
    sendPasswordResetEmail: vi.fn(),
    reload: vi.fn(),
    signOut: vi.fn(),
    deleteUser: vi.fn(),
    reauthenticateWithCredential: vi.fn(),
    reauthenticateWithPopup: vi.fn(),
    GoogleAuthProvider,
    EmailAuthProvider,
    getDocs: vi.fn(),
    writeBatch: vi.fn(),
    collection: vi.fn(),
  };
});

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: firebase.onAuthStateChanged,
  getRedirectResult: firebase.getRedirectResult,
  signInWithEmailAndPassword: firebase.signInWithEmailAndPassword,
  createUserWithEmailAndPassword: firebase.createUserWithEmailAndPassword,
  updateProfile: firebase.updateProfile,
  sendEmailVerification: firebase.sendEmailVerification,
  signInWithRedirect: firebase.signInWithRedirect,
  linkWithRedirect: firebase.linkWithRedirect,
  linkWithCredential: firebase.linkWithCredential,
  sendPasswordResetEmail: firebase.sendPasswordResetEmail,
  reload: firebase.reload,
  signOut: firebase.signOut,
  deleteUser: firebase.deleteUser,
  reauthenticateWithCredential: firebase.reauthenticateWithCredential,
  reauthenticateWithPopup: firebase.reauthenticateWithPopup,
  GoogleAuthProvider: firebase.GoogleAuthProvider,
  EmailAuthProvider: firebase.EmailAuthProvider,
}));
vi.mock('firebase/firestore', () => ({
  getDocs: firebase.getDocs,
  writeBatch: firebase.writeBatch,
  collection: firebase.collection,
}));

import { FIREBASE_LOADER } from '../firebase/firebase-loader';
import { AuthService } from './auth.service';
import { GUEST_CHOICE_STORAGE_KEY, GuestChoice } from './guest-choice';

interface FakeUser {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
  photoURL: string | null;
  providerData: Array<{ providerId: string }>;
}

function makeUser(overrides: Partial<FakeUser> = {}): FakeUser {
  return {
    uid: 'reader-1',
    email: 'reader@example.com',
    emailVerified: false,
    displayName: null,
    photoURL: null,
    providerData: [{ providerId: 'password' }],
    ...overrides,
  };
}

function authError(code: string): Error & { code: string } {
  return Object.assign(new Error(code), { code });
}

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('AuthService', () => {
  const auth: { currentUser: FakeUser | null } = { currentUser: null };
  const db = { name: 'db' };
  let stateCallbacks: Array<(user: FakeUser | null) => void>;
  let loadFirebase: ReturnType<typeof vi.fn>;
  let clearLocalCache: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    auth.currentUser = null;
    stateCallbacks = [];
    clearLocalCache = vi.fn().mockResolvedValue(undefined);
    loadFirebase = vi
      .fn()
      .mockResolvedValue({ app: { name: 'app' }, auth, db, clearLocalCache });
    TestBed.configureTestingModule({
      providers: [{ provide: FIREBASE_LOADER, useValue: loadFirebase }],
    });
    firebase.getRedirectResult.mockResolvedValue(null);
    firebase.EmailAuthProvider.credential.mockImplementation(
      (email: string, password: string) => ({ email, password }),
    );
    firebase.collection.mockImplementation((_db: unknown, ...segments: string[]) =>
      segments.join('/'),
    );
    firebase.getDocs.mockResolvedValue({ docs: [] });
    firebase.writeBatch.mockImplementation(() => ({
      delete: vi.fn(),
      commit: vi.fn(async () => undefined),
    }));
    firebase.onAuthStateChanged.mockImplementation(
      (_auth: unknown, next: (user: FakeUser | null) => void) => {
        stateCallbacks.push(next);
        next(auth.currentUser);
        return vi.fn();
      },
    );
  });

  it('does not load Firebase on construction and initializes lazily only once', async () => {
    const service = TestBed.inject(AuthService);

    expect(loadFirebase).not.toHaveBeenCalled();
    expect(service.status()).toBe('loading');
    expect(service.user()).toBeUndefined();
    expect(service.isSignedIn()).toBe(false);

    await Promise.all([service.whenReady(), service.whenReady()]);
    await service.whenReady();

    expect(loadFirebase).toHaveBeenCalledTimes(1);
    expect(firebase.onAuthStateChanged).toHaveBeenCalledTimes(1);
    expect(service.status()).toBe('signed-out');
    expect(service.user()).toBeNull();
  });

  it('stays loading until the first auth state is delivered', async () => {
    firebase.onAuthStateChanged.mockImplementation(
      (_auth: unknown, next: (user: FakeUser | null) => void) => {
        stateCallbacks.push(next);
        return vi.fn();
      },
    );
    const service = TestBed.inject(AuthService);
    let ready = false;
    const pending = service.whenReady().then(() => {
      ready = true;
    });
    await tick();

    expect(ready).toBe(false);
    expect(service.status()).toBe('loading');

    stateCallbacks[0](makeUser());
    await pending;

    expect(service.status()).toBe('signed-in');
    expect(service.isSignedIn()).toBe(true);
    expect(service.user()).toEqual({
      uid: 'reader-1',
      email: 'reader@example.com',
      emailVerified: false,
      displayName: null,
      photoURL: null,
      providerIds: ['password'],
    });
  });

  it('resolves ready as signed-out when initialization fails', async () => {
    loadFirebase.mockRejectedValue(new Error('offline'));
    const service = TestBed.inject(AuthService);

    await expect(service.whenReady()).resolves.toBeUndefined();
    expect(service.status()).toBe('signed-out');
    expect(service.user()).toBeNull();
    expect(await service.signIn('reader@example.com', 'secret123')).toEqual({
      ok: false,
      error: 'generic',
    });
  });

  it('tracks later auth state changes', async () => {
    const service = TestBed.inject(AuthService);
    await service.whenReady();

    stateCallbacks[0](makeUser({ emailVerified: true }));
    expect(service.status()).toBe('signed-in');
    expect(service.user()?.emailVerified).toBe(true);

    stateCallbacks[0](null);
    expect(service.status()).toBe('signed-out');
    expect(service.user()).toBeNull();
  });

  it('clears a remembered guest choice when a signed-in user is observed', async () => {
    localStorage.setItem(GUEST_CHOICE_STORAGE_KEY, '1');
    auth.currentUser = makeUser();
    const service = TestBed.inject(AuthService);
    const guest = TestBed.inject(GuestChoice);
    expect(guest.isGuest()).toBe(true);

    await service.whenReady();

    expect(service.isSignedIn()).toBe(true);
    expect(guest.isGuest()).toBe(false);
    expect(localStorage.getItem(GUEST_CHOICE_STORAGE_KEY)).toBeNull();
  });

  it('signs in with a trimmed email, updates the user, and clears guest mode', async () => {
    localStorage.setItem(GUEST_CHOICE_STORAGE_KEY, '1');
    const user = makeUser();
    firebase.signInWithEmailAndPassword.mockResolvedValue({ user });
    const service = TestBed.inject(AuthService);
    const guest = TestBed.inject(GuestChoice);
    expect(guest.isGuest()).toBe(true);

    const result = await service.signIn('  reader@example.com ', 'secret123');

    expect(result).toEqual({ ok: true });
    expect(firebase.signInWithEmailAndPassword).toHaveBeenCalledWith(
      auth,
      'reader@example.com',
      'secret123',
    );
    expect(service.user()?.email).toBe('reader@example.com');
    expect(guest.isGuest()).toBe(false);
  });

  it('maps sign-in failures to auth error keys', async () => {
    firebase.signInWithEmailAndPassword.mockRejectedValue(authError('auth/invalid-credential'));
    const service = TestBed.inject(AuthService);

    expect(await service.signIn('reader@example.com', 'wrong-password')).toEqual({
      ok: false,
      error: 'invalidCredentials',
    });
    expect(service.isSignedIn()).toBe(false);
  });

  it('registers with a trimmed display name and sends a verification email', async () => {
    const user = makeUser({ displayName: null });
    firebase.createUserWithEmailAndPassword.mockResolvedValue({ user });
    firebase.updateProfile.mockResolvedValue(undefined);
    firebase.sendEmailVerification.mockResolvedValue(undefined);
    const service = TestBed.inject(AuthService);

    const result = await service.register(' reader@example.com ', 'secret123', '  Nele  ');

    expect(result).toEqual({ ok: true });
    expect(firebase.createUserWithEmailAndPassword).toHaveBeenCalledWith(
      auth,
      'reader@example.com',
      'secret123',
    );
    expect(firebase.updateProfile).toHaveBeenCalledWith(user, { displayName: 'Nele' });
    expect(firebase.sendEmailVerification).toHaveBeenCalledWith(user);
    expect(service.user()).toMatchObject({
      uid: 'reader-1',
      email: 'reader@example.com',
      displayName: 'Nele',
      providerIds: ['password'],
    });
  });

  it('registers without a display name and ignores verification email failures', async () => {
    const user = makeUser();
    firebase.createUserWithEmailAndPassword.mockResolvedValue({ user });
    firebase.sendEmailVerification.mockRejectedValue(authError('auth/too-many-requests'));
    const service = TestBed.inject(AuthService);

    const result = await service.register('reader@example.com', 'secret123');

    expect(result).toEqual({ ok: true });
    expect(firebase.updateProfile).not.toHaveBeenCalled();
    expect(service.user()?.displayName).toBeNull();
  });

  it('resolves register while the verification email is pending and ignores its rejection', async () => {
    const user = makeUser();
    firebase.createUserWithEmailAndPassword.mockResolvedValue({ user });
    let rejectVerification!: (error: unknown) => void;
    firebase.sendEmailVerification.mockReturnValue(
      new Promise<void>((_resolve, reject) => {
        rejectVerification = reject;
      }),
    );
    const service = TestBed.inject(AuthService);

    const result = await service.register('reader@example.com', 'secret123');

    expect(result).toEqual({ ok: true });
    expect(firebase.sendEmailVerification).toHaveBeenCalledWith(user);
    expect(service.user()?.email).toBe('reader@example.com');

    rejectVerification(authError('auth/too-many-requests'));
    await tick();
  });

  it('ignores auth state updates while registration is still awaiting the profile update', async () => {
    const user = makeUser();
    firebase.createUserWithEmailAndPassword.mockResolvedValue({ user });
    let finishProfile!: () => void;
    firebase.updateProfile.mockReturnValue(
      new Promise<void>((resolve) => {
        finishProfile = resolve;
      }),
    );
    firebase.sendEmailVerification.mockResolvedValue(undefined);
    const service = TestBed.inject(AuthService);
    await service.whenReady();
    expect(service.status()).toBe('signed-out');

    const pending = service.register('reader@example.com', 'secret123', 'Nele');
    await tick();

    stateCallbacks[0](user);
    expect(service.status()).toBe('signed-out');
    expect(service.user()).toBeNull();

    finishProfile();
    expect(await pending).toEqual({ ok: true });
    expect(service.user()).toMatchObject({
      uid: 'reader-1',
      email: 'reader@example.com',
      displayName: 'Nele',
    });
    expect(service.status()).toBe('signed-in');
  });

  it('applies auth state updates again after a failed registration', async () => {
    const user = makeUser();
    firebase.createUserWithEmailAndPassword.mockResolvedValue({ user });
    firebase.updateProfile.mockRejectedValue(authError('auth/network-request-failed'));
    const service = TestBed.inject(AuthService);
    await service.whenReady();

    expect(await service.register('reader@example.com', 'secret123', 'Nele')).toEqual({
      ok: false,
      error: 'network',
    });

    stateCallbacks[0](user);
    expect(service.isSignedIn()).toBe(true);
  });

  it('maps registration failures', async () => {
    firebase.createUserWithEmailAndPassword.mockRejectedValue(
      authError('auth/email-already-in-use'),
    );
    const service = TestBed.inject(AuthService);

    expect(await service.register('reader@example.com', 'secret123')).toEqual({
      ok: false,
      error: 'emailAlreadyInUse',
    });
  });

  it('starts Google sign-in through a redirect', async () => {
    firebase.signInWithRedirect.mockResolvedValue(undefined);
    const service = TestBed.inject(AuthService);

    const result = await service.signInWithGoogle();

    expect(result).toEqual({ ok: true });
    expect(firebase.signInWithRedirect).toHaveBeenCalledTimes(1);
    const [calledAuth, provider] = firebase.signInWithRedirect.mock.calls[0];
    expect(calledAuth).toBe(auth);
    expect(provider).toBeInstanceOf(firebase.GoogleAuthProvider);
  });

  it('maps Google redirect failures', async () => {
    firebase.signInWithRedirect.mockRejectedValue(authError('auth/unauthorized-domain'));
    const service = TestBed.inject(AuthService);

    expect(await service.signInWithGoogle()).toEqual({
      ok: false,
      error: 'unauthorizedDomain',
    });
  });

  it('links Google for a signed-in user and reports signed-out users', async () => {
    const user = makeUser({ providerData: [{ providerId: 'google.com' }] });
    auth.currentUser = user;
    firebase.linkWithRedirect.mockResolvedValue(undefined);
    const service = TestBed.inject(AuthService);

    expect(await service.linkGoogle()).toEqual({ ok: true });
    expect(firebase.linkWithRedirect).toHaveBeenCalledTimes(1);
    expect(firebase.linkWithRedirect.mock.calls[0][0]).toBe(user);
    expect(firebase.linkWithRedirect.mock.calls[0][1]).toBeInstanceOf(
      firebase.GoogleAuthProvider,
    );

    auth.currentUser = null;
    expect(await service.linkGoogle()).toEqual({ ok: false, error: 'notSignedIn' });
  });

  it('links a password credential and updates the user providers', async () => {
    const user = makeUser({ providerData: [{ providerId: 'google.com' }] });
    auth.currentUser = user;
    const linked = makeUser({
      providerData: [{ providerId: 'google.com' }, { providerId: 'password' }],
    });
    firebase.linkWithCredential.mockResolvedValue({ user: linked });
    const service = TestBed.inject(AuthService);

    const result = await service.linkPassword('secret123');

    expect(result).toEqual({ ok: true });
    expect(firebase.EmailAuthProvider.credential).toHaveBeenCalledWith(
      'reader@example.com',
      'secret123',
    );
    expect(firebase.linkWithCredential).toHaveBeenCalledWith(user, {
      email: 'reader@example.com',
      password: 'secret123',
    });
    expect(service.user()?.providerIds).toEqual(['google.com', 'password']);
  });

  it('maps password link failures', async () => {
    auth.currentUser = makeUser({ providerData: [{ providerId: 'google.com' }] });
    firebase.linkWithCredential.mockRejectedValue(authError('auth/provider-already-linked'));
    const service = TestBed.inject(AuthService);

    expect(await service.linkPassword('secret123')).toEqual({
      ok: false,
      error: 'providerAlreadyLinked',
    });
  });

  it('sends reset emails without revealing missing accounts', async () => {
    firebase.sendPasswordResetEmail.mockResolvedValue(undefined);
    const service = TestBed.inject(AuthService);

    expect(await service.resetPassword(' reader@example.com ')).toEqual({ ok: true });
    expect(firebase.sendPasswordResetEmail).toHaveBeenCalledWith(auth, 'reader@example.com');

    firebase.sendPasswordResetEmail.mockRejectedValue(authError('auth/user-not-found'));
    expect(await service.resetPassword('nobody@example.com')).toEqual({ ok: true });

    firebase.sendPasswordResetEmail.mockRejectedValue(authError('auth/network-request-failed'));
    expect(await service.resetPassword('reader@example.com')).toEqual({
      ok: false,
      error: 'network',
    });
  });

  it('resends verification emails and refreshes the user profile', async () => {
    const user = makeUser();
    auth.currentUser = user;
    firebase.sendEmailVerification.mockResolvedValue(undefined);
    firebase.reload.mockImplementation(async (current: FakeUser) => {
      current.emailVerified = true;
    });
    const service = TestBed.inject(AuthService);

    expect(await service.resendVerificationEmail()).toEqual({ ok: true });
    expect(firebase.sendEmailVerification).toHaveBeenCalledWith(user);

    expect(await service.refreshUser()).toEqual({ ok: true });
    expect(firebase.reload).toHaveBeenCalledWith(user);
    expect(service.user()?.emailVerified).toBe(true);
  });

  it('reports signed-out users for resend and refresh', async () => {
    const service = TestBed.inject(AuthService);

    expect(await service.resendVerificationEmail()).toEqual({
      ok: false,
      error: 'notSignedIn',
    });
    expect(await service.refreshUser()).toEqual({ ok: false, error: 'notSignedIn' });
    expect(firebase.sendEmailVerification).not.toHaveBeenCalled();
    expect(firebase.reload).not.toHaveBeenCalled();
  });

  it('signs out, clears the user, and clears guest mode', async () => {
    auth.currentUser = makeUser();
    firebase.signOut.mockResolvedValue(undefined);
    const service = TestBed.inject(AuthService);
    const guest = TestBed.inject(GuestChoice);
    await service.whenReady();
    guest.choose();

    const result = await service.signOut();

    expect(result).toEqual({ ok: true });
    expect(firebase.signOut).toHaveBeenCalledWith(auth);
    expect(clearLocalCache).toHaveBeenCalledTimes(1);
    expect(firebase.signOut.mock.invocationCallOrder[0]).toBeLessThan(
      clearLocalCache.mock.invocationCallOrder[0],
    );
    expect(service.user()).toBeNull();
    expect(service.status()).toBe('signed-out');
    expect(guest.isGuest()).toBe(false);
    expect(localStorage.getItem(GUEST_CHOICE_STORAGE_KEY)).toBeNull();
  });

  it('skips clearing the local cache when Firebase sign-out fails', async () => {
    auth.currentUser = makeUser();
    firebase.signOut.mockRejectedValue(authError('auth/network-request-failed'));
    const service = TestBed.inject(AuthService);
    await service.whenReady();

    expect(await service.signOut()).toEqual({ ok: false, error: 'network' });
    expect(clearLocalCache).not.toHaveBeenCalled();
    expect(service.isSignedIn()).toBe(true);
  });

  it('signs out and clears guest mode even when clearing the local cache fails', async () => {
    auth.currentUser = makeUser();
    firebase.signOut.mockResolvedValue(undefined);
    clearLocalCache.mockRejectedValue(new Error('cache cleanup failed'));
    const service = TestBed.inject(AuthService);
    const guest = TestBed.inject(GuestChoice);
    await service.whenReady();
    guest.choose();

    expect(await service.signOut()).toEqual({ ok: false, error: 'generic' });
    expect(clearLocalCache).toHaveBeenCalledTimes(1);
    expect(service.user()).toBeNull();
    expect(service.status()).toBe('signed-out');
    expect(guest.isGuest()).toBe(false);
    expect(localStorage.getItem(GUEST_CHOICE_STORAGE_KEY)).toBeNull();
  });

  it('surfaces redirect errors from getRedirectResult and clears them on request', async () => {
    firebase.getRedirectResult.mockRejectedValue(
      authError('auth/account-exists-with-different-credential'),
    );
    const service = TestBed.inject(AuthService);

    await service.whenReady();
    await tick();

    expect(service.redirectError()).toBe('linkedOtherProvider');
    service.clearRedirectError();
    expect(service.redirectError()).toBeNull();
  });

  it('applies a user returned by getRedirectResult and clears guest mode', async () => {
    localStorage.setItem(GUEST_CHOICE_STORAGE_KEY, '1');
    const user = makeUser({ providerData: [{ providerId: 'google.com' }] });
    firebase.getRedirectResult.mockResolvedValue({ user });
    const service = TestBed.inject(AuthService);
    const guest = TestBed.inject(GuestChoice);
    expect(guest.isGuest()).toBe(true);

    await service.whenReady();
    await tick();

    expect(service.user()).toMatchObject({ uid: 'reader-1', providerIds: ['google.com'] });
    expect(guest.isGuest()).toBe(false);
  });

  describe('deleteAccount', () => {
    it('requires a signed-in user', async () => {
      const service = TestBed.inject(AuthService);

      expect(await service.deleteAccount('secret123')).toEqual({
        ok: false,
        error: 'notSignedIn',
      });
      expect(firebase.reauthenticateWithCredential).not.toHaveBeenCalled();
      expect(firebase.deleteUser).not.toHaveBeenCalled();
    });

    it('requires the current password for password accounts before any work', async () => {
      auth.currentUser = makeUser({
        providerData: [{ providerId: 'password' }, { providerId: 'google.com' }],
      });
      const service = TestBed.inject(AuthService);

      expect(await service.deleteAccount()).toEqual({
        ok: false,
        error: 'passwordRequired',
      });
      expect(await service.deleteAccount('')).toEqual({
        ok: false,
        error: 'passwordRequired',
      });
      expect(firebase.reauthenticateWithCredential).not.toHaveBeenCalled();
      expect(firebase.getDocs).not.toHaveBeenCalled();
    });

    it('reauthenticates with the password, deletes library documents, then deletes the user', async () => {
      const user = makeUser({ providerData: [{ providerId: 'password' }] });
      auth.currentUser = user;
      const events: string[] = [];
      localStorage.setItem(GUEST_CHOICE_STORAGE_KEY, '1');
      firebase.reauthenticateWithCredential.mockImplementation(async () => {
        events.push('reauth');
      });
      firebase.getDocs.mockImplementation(async (path: string) => {
        events.push(`read:${path}`);
        return {
          docs: path.endsWith('/books') ? [{ ref: 'book-ref' }] : [{ ref: 'cover-ref' }],
        };
      });
      firebase.writeBatch.mockImplementation(() => {
        const deleted: string[] = [];
        return {
          delete: (ref: string) => {
            deleted.push(ref);
          },
          commit: async () => {
            events.push(`commit:${deleted.join(',')}`);
          },
        };
      });
      clearLocalCache.mockImplementation(async () => {
        events.push('clearCache');
      });
      firebase.deleteUser.mockImplementation(async () => {
        events.push('deleteUser');
      });
      const service = TestBed.inject(AuthService);
      const guest = TestBed.inject(GuestChoice);
      await service.whenReady();
      guest.choose();
      expect(guest.isGuest()).toBe(true);

      const result = await service.deleteAccount('secret123');

      expect(result).toEqual({ ok: true });
      expect(firebase.EmailAuthProvider.credential).toHaveBeenCalledWith(
        'reader@example.com',
        'secret123',
      );
      expect(firebase.reauthenticateWithCredential).toHaveBeenCalledWith(user, {
        email: 'reader@example.com',
        password: 'secret123',
      });
      expect(events).toEqual([
        'reauth',
        'read:users/reader-1/books',
        'commit:book-ref',
        'read:users/reader-1/covers',
        'commit:cover-ref',
        'clearCache',
        'deleteUser',
      ]);
      expect(service.user()).toBeNull();
      expect(guest.isGuest()).toBe(false);
      expect(localStorage.getItem(GUEST_CHOICE_STORAGE_KEY)).toBeNull();
    });

    it('reauthenticates Google-only accounts with a Google popup instead of a password', async () => {
      const user = makeUser({ providerData: [{ providerId: 'google.com' }] });
      auth.currentUser = user;
      firebase.reauthenticateWithPopup.mockResolvedValue({ user });
      firebase.deleteUser.mockResolvedValue(undefined);
      const service = TestBed.inject(AuthService);

      const result = await service.deleteAccount();

      expect(result).toEqual({ ok: true });
      expect(firebase.reauthenticateWithPopup).toHaveBeenCalledTimes(1);
      expect(firebase.reauthenticateWithPopup.mock.calls[0][0]).toBe(user);
      expect(firebase.reauthenticateWithPopup.mock.calls[0][1]).toBeInstanceOf(
        firebase.GoogleAuthProvider,
      );
      expect(firebase.reauthenticateWithCredential).not.toHaveBeenCalled();
      expect(firebase.deleteUser).toHaveBeenCalledWith(user);
      expect(service.user()).toBeNull();
    });

    it('stops before deleting the user when Firestore deletion fails', async () => {
      auth.currentUser = makeUser({ providerData: [{ providerId: 'password' }] });
      firebase.reauthenticateWithCredential.mockResolvedValue({ user: auth.currentUser });
      firebase.getDocs.mockRejectedValue(new Error('permission-denied'));
      const service = TestBed.inject(AuthService);

      expect(await service.deleteAccount('secret123')).toEqual({
        ok: false,
        error: 'deleteFailed',
      });
      expect(clearLocalCache).not.toHaveBeenCalled();
      expect(firebase.deleteUser).not.toHaveBeenCalled();
      expect(service.isSignedIn()).toBe(true);
    });

    it('stops before deleting the user when clearing the local cache fails', async () => {
      const user = makeUser({ providerData: [{ providerId: 'password' }] });
      auth.currentUser = user;
      firebase.reauthenticateWithCredential.mockResolvedValue({ user });
      clearLocalCache.mockRejectedValue(new Error('cache cleanup failed'));
      const service = TestBed.inject(AuthService);

      expect(await service.deleteAccount('secret123')).toEqual({
        ok: false,
        error: 'generic',
      });
      expect(clearLocalCache).toHaveBeenCalledTimes(1);
      expect(firebase.deleteUser).not.toHaveBeenCalled();
      expect(service.isSignedIn()).toBe(true);
      expect(service.user()?.uid).toBe('reader-1');
    });

    it('maps reauthentication failures and does not touch the library', async () => {
      auth.currentUser = makeUser({ providerData: [{ providerId: 'password' }] });
      firebase.reauthenticateWithCredential.mockRejectedValue(authError('auth/wrong-password'));
      const service = TestBed.inject(AuthService);

      expect(await service.deleteAccount('wrong-password')).toEqual({
        ok: false,
        error: 'invalidCredentials',
      });
      expect(firebase.getDocs).not.toHaveBeenCalled();
      expect(firebase.deleteUser).not.toHaveBeenCalled();
    });

    it('maps user deletion failures after the library is removed', async () => {
      auth.currentUser = makeUser({ providerData: [{ providerId: 'password' }] });
      firebase.reauthenticateWithCredential.mockResolvedValue({ user: auth.currentUser });
      firebase.deleteUser.mockRejectedValue(authError('auth/requires-recent-login'));
      const service = TestBed.inject(AuthService);

      expect(await service.deleteAccount('secret123')).toEqual({
        ok: false,
        error: 'requiresRecentLogin',
      });
      expect(firebase.getDocs).toHaveBeenCalledTimes(2);
      expect(firebase.deleteUser).toHaveBeenCalledTimes(1);
    });
  });
});
