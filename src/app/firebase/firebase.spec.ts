import { beforeEach, describe, expect, it, vi } from 'vitest';

const firebase = vi.hoisted(() => ({
  initializeApp: vi.fn(),
  getAuth: vi.fn(),
  connectAuthEmulator: vi.fn(),
  initializeFirestore: vi.fn(),
  persistentLocalCache: vi.fn(),
  persistentMultipleTabManager: vi.fn(),
  connectFirestoreEmulator: vi.fn(),
}));

vi.mock('firebase/app', () => ({ initializeApp: firebase.initializeApp }));
vi.mock('firebase/auth', () => ({
  getAuth: firebase.getAuth,
  connectAuthEmulator: firebase.connectAuthEmulator,
}));
vi.mock('firebase/firestore', () => ({
  initializeFirestore: firebase.initializeFirestore,
  persistentLocalCache: firebase.persistentLocalCache,
  persistentMultipleTabManager: firebase.persistentMultipleTabManager,
  connectFirestoreEmulator: firebase.connectFirestoreEmulator,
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
    firebase.getAuth.mockReturnValue(auth);
    firebase.persistentMultipleTabManager.mockReturnValue(tabManager);
    firebase.persistentLocalCache.mockReturnValue(cache);
    firebase.initializeFirestore.mockReturnValue(db);
  });

  it('initializes Firestore with persistent multi-tab cache and undefined property support', async () => {
    const client = await initializeFirebase({ options });

    expect(client).toEqual({ app, auth, db });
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

  it('initializes once and reuses the client across loads', async () => {
    const first = await loadFirebase();
    const second = await loadFirebase();

    expect(first).toBe(second);
    expect(firebase.initializeApp).toHaveBeenCalledTimes(1);
    expect(firebase.initializeFirestore).toHaveBeenCalledTimes(1);
  });
});
