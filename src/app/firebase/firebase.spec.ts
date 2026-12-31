import { beforeEach, describe, expect, it, vi } from 'vitest';

const firebase = vi.hoisted(() => ({
  initializeApp: vi.fn(),
  deleteApp: vi.fn(),
  getAuth: vi.fn(),
  connectAuthEmulator: vi.fn(),
  initializeFirestore: vi.fn(),
  persistentLocalCache: vi.fn(),
  persistentMultipleTabManager: vi.fn(),
  connectFirestoreEmulator: vi.fn(),
  terminate: vi.fn(),
  clearIndexedDbPersistence: vi.fn(),
}));

vi.mock('firebase/app', () => ({
  initializeApp: firebase.initializeApp,
  deleteApp: firebase.deleteApp,
}));
vi.mock('firebase/auth', () => ({
  getAuth: firebase.getAuth,
  connectAuthEmulator: firebase.connectAuthEmulator,
}));
vi.mock('firebase/firestore', () => ({
  initializeFirestore: firebase.initializeFirestore,
  persistentLocalCache: firebase.persistentLocalCache,
  persistentMultipleTabManager: firebase.persistentMultipleTabManager,
  connectFirestoreEmulator: firebase.connectFirestoreEmulator,
  terminate: firebase.terminate,
  clearIndexedDbPersistence: firebase.clearIndexedDbPersistence,
}));

import { initializeFirebase, loadFirebase } from './firebase';

const options = {
  apiKey: 'api-key',
  authDomain: 'example.firebaseapp.com',
  projectId: 'example',
};
const emulators = {
  authUrl: 'http://127.0.0.1:9099',
  firestoreHost: '127.0.0.1',
  firestorePort: 8080,
};

describe('Firebase', () => {
  const app = { name: 'app' };
  const auth = { name: 'auth' };
  const db = { name: 'db' };
  const tabManager = { name: 'tab-manager' };
  const cache = { name: 'cache' };

  beforeEach(() => {
    vi.clearAllMocks();
    firebase.initializeApp.mockReturnValue(app);
    firebase.deleteApp.mockResolvedValue(undefined);
    firebase.getAuth.mockReturnValue(auth);
    firebase.persistentMultipleTabManager.mockReturnValue(tabManager);
    firebase.persistentLocalCache.mockReturnValue(cache);
    firebase.initializeFirestore.mockReturnValue(db);
    firebase.terminate.mockResolvedValue(undefined);
    firebase.clearIndexedDbPersistence.mockResolvedValue(undefined);
  });

  it('initializes Firestore with persistent multi-tab cache and undefined property support', async () => {
    const client = await initializeFirebase({ options });

    expect(client).toEqual({ app, auth, db, clearLocalCache: expect.any(Function) });
    expect(firebase.initializeApp).toHaveBeenCalledWith(options);
    expect(firebase.getAuth).toHaveBeenCalledWith(app);
    expect(firebase.persistentLocalCache).toHaveBeenCalledWith({ tabManager });
    expect(firebase.initializeFirestore).toHaveBeenCalledWith(app, {
      localCache: cache,
      ignoreUndefinedProperties: true,
    });
    expect(firebase.connectAuthEmulator).not.toHaveBeenCalled();
    expect(firebase.connectFirestoreEmulator).not.toHaveBeenCalled();
  });

  it('connects both emulators when configured', async () => {
    await initializeFirebase({ options, emulators });

    expect(firebase.connectAuthEmulator).toHaveBeenCalledWith(auth, emulators.authUrl, {
      disableWarnings: true,
    });
    expect(firebase.connectFirestoreEmulator).toHaveBeenCalledWith(
      db,
      emulators.firestoreHost,
      emulators.firestorePort,
    );
  });

  it('terminates Firestore, clears persistence, and deletes the Firebase app', async () => {
    const events: string[] = [];
    firebase.terminate.mockImplementation(async () => {
      events.push('terminate');
    });
    firebase.clearIndexedDbPersistence.mockImplementation(async () => {
      events.push('clearIndexedDbPersistence');
    });
    firebase.deleteApp.mockImplementation(async () => {
      events.push('deleteApp');
    });
    const client = await initializeFirebase({ options });

    await client.clearLocalCache();

    expect(events).toEqual(['terminate', 'clearIndexedDbPersistence', 'deleteApp']);
    expect(firebase.terminate).toHaveBeenCalledWith(db);
    expect(firebase.clearIndexedDbPersistence).toHaveBeenCalledWith(db);
    expect(firebase.deleteApp).toHaveBeenCalledWith(app);
  });

  it('rejects when terminating Firestore fails and skips clearing persistence', async () => {
    const failure = new Error('terminate failed');
    firebase.terminate.mockRejectedValue(failure);
    const client = await initializeFirebase({ options });

    await expect(client.clearLocalCache()).rejects.toBe(failure);
    expect(firebase.clearIndexedDbPersistence).not.toHaveBeenCalled();
    expect(firebase.deleteApp).not.toHaveBeenCalled();
  });

  it('rejects when clearing the persisted local cache fails', async () => {
    const failure = new Error('clear failed');
    firebase.clearIndexedDbPersistence.mockRejectedValue(failure);
    const client = await initializeFirebase({ options });

    await expect(client.clearLocalCache()).rejects.toBe(failure);
    expect(firebase.deleteApp).toHaveBeenCalledWith(app);
  });

  it('initializes once and reuses the client across loads', async () => {
    const first = await loadFirebase();
    const second = await loadFirebase();

    expect(first).toBe(second);
    expect(firebase.initializeApp).toHaveBeenCalledTimes(1);
    expect(firebase.initializeFirestore).toHaveBeenCalledTimes(1);

    await first.clearLocalCache();
  });

  it('loads a fresh client after the local cache is cleared', async () => {
    const first = await loadFirebase();

    await first.clearLocalCache();
    const second = await loadFirebase();

    expect(second).not.toBe(first);
    expect(firebase.initializeApp).toHaveBeenCalledTimes(2);
    expect(firebase.deleteApp).toHaveBeenCalledTimes(1);
    expect(firebase.initializeFirestore).toHaveBeenCalledTimes(2);

    await second.clearLocalCache();
  });

  it('keeps the current client cached until clearing the local cache finishes', async () => {
    const first = await loadFirebase();
    let finishClear: () => void = () => {};
    firebase.clearIndexedDbPersistence.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishClear = resolve;
        }),
    );
    const clearing = first.clearLocalCache();
    await vi.waitFor(() => {
      expect(firebase.clearIndexedDbPersistence).toHaveBeenCalled();
    });

    expect(await loadFirebase()).toBe(first);
    expect(firebase.initializeApp).toHaveBeenCalledTimes(1);

    finishClear();
    await clearing;
    firebase.clearIndexedDbPersistence.mockResolvedValue(undefined);
    const second = await loadFirebase();

    expect(second).not.toBe(first);
    expect(firebase.initializeApp).toHaveBeenCalledTimes(2);
    expect(firebase.deleteApp).toHaveBeenCalledTimes(1);

    await second.clearLocalCache();
  });

  it('loads a fresh client after clearing the local cache fails', async () => {
    const first = await loadFirebase();
    const failure = new Error('clear failed');
    firebase.clearIndexedDbPersistence.mockRejectedValue(failure);

    await expect(first.clearLocalCache()).rejects.toBe(failure);
    firebase.clearIndexedDbPersistence.mockResolvedValue(undefined);
    const second = await loadFirebase();

    expect(second).not.toBe(first);
    expect(firebase.initializeApp).toHaveBeenCalledTimes(2);
    expect(firebase.deleteApp).toHaveBeenCalledTimes(1);
    expect(firebase.initializeFirestore).toHaveBeenCalledTimes(2);

    await second.clearLocalCache();
  });
});
