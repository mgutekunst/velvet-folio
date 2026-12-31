import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const firebase = vi.hoisted(() => {
  interface FakeUser {
    uid: string;
    email: string;
    emailVerified: boolean;
    displayName: string | null;
    photoURL: string | null;
    providerData: Array<{ providerId: string }>;
  }

  interface FakeAuth {
    app: FakeApp;
    currentUser: FakeUser | null;
    deleted: boolean;
  }

  interface FakeDb {
    app: FakeApp;
    terminated: boolean;
  }

  interface FakeApp {
    deleted: boolean;
    auth?: FakeAuth;
    db?: FakeDb;
  }

  let currentApp: FakeApp | undefined;

  const initializeApp = vi.fn((_options: unknown) => {
    if (currentApp && !currentApp.deleted) {
      return currentApp;
    }
    const app: FakeApp = { deleted: false };
    currentApp = app;
    return app;
  });

  const deleteApp = vi.fn(async (app: FakeApp) => {
    app.deleted = true;
    if (app.auth) {
      app.auth.deleted = true;
    }
    if (currentApp === app) {
      currentApp = undefined;
    }
  });

  const getAuth = vi.fn((app: FakeApp) => {
    app.auth ??= { app, currentUser: null, deleted: false };
    return app.auth;
  });

  const connectAuthEmulator = vi.fn();
  const onAuthStateChanged = vi.fn(
    (auth: FakeAuth, next: (user: FakeUser | null) => void) => {
      next(auth.currentUser);
      return () => {};
    },
  );
  const signInWithEmailAndPassword = vi.fn(async (auth: FakeAuth, email: string) => {
    if (auth.deleted) {
      throw Object.assign(new Error('The auth instance was deleted.'), {
        code: 'auth/network-request-failed',
      });
    }
    const user: FakeUser = {
      uid: 'reader-1',
      email,
      emailVerified: false,
      displayName: null,
      photoURL: null,
      providerData: [{ providerId: 'password' }],
    };
    auth.currentUser = user;
    return { user };
  });
  const signOut = vi.fn(async (auth: FakeAuth) => {
    auth.currentUser = null;
  });

  const initializeFirestore = vi.fn((app: FakeApp) => {
    if (app.db) {
      return app.db;
    }
    const db: FakeDb = { app, terminated: false };
    app.db = db;
    return db;
  });
  const terminate = vi.fn(async (db: FakeDb) => {
    db.terminated = true;
  });
  const clearIndexedDbPersistence = vi.fn(async (db: FakeDb) => {
    if (!db.terminated) {
      throw new Error('Persistence can only be cleared after termination.');
    }
  });
  const persistentLocalCache = vi.fn((settings: unknown) => settings);
  const persistentMultipleTabManager = vi.fn(() => ({}));
  const connectFirestoreEmulator = vi.fn();
  const collection = vi.fn((db: FakeDb, ...segments: string[]) => ({
    db,
    path: segments.join('/'),
  }));
  const getDocs = vi.fn(async (reference: { db: FakeDb }) => {
    if (reference.db.terminated || reference.db.app.deleted) {
      throw Object.assign(new Error('The client has already been terminated.'), {
        code: 'failed-precondition',
      });
    }
    return {
      docs: [
        {
          id: 'cloud-book',
          data: () => ({
            title: 'Cloud Book',
            status: 'currently-reading',
            createdAt: new Date(1_700_000_000_000),
          }),
        },
      ],
    };
  });

  const reset = () => {
    currentApp = undefined;
  };

  return {
    initializeApp,
    deleteApp,
    getAuth,
    connectAuthEmulator,
    onAuthStateChanged,
    signInWithEmailAndPassword,
    signOut,
    initializeFirestore,
    terminate,
    clearIndexedDbPersistence,
    persistentLocalCache,
    persistentMultipleTabManager,
    connectFirestoreEmulator,
    collection,
    getDocs,
    reset,
  };
});

vi.mock('firebase/app', () => ({
  initializeApp: firebase.initializeApp,
  deleteApp: firebase.deleteApp,
}));
vi.mock('firebase/auth', () => ({
  getAuth: firebase.getAuth,
  connectAuthEmulator: firebase.connectAuthEmulator,
  onAuthStateChanged: firebase.onAuthStateChanged,
  signInWithEmailAndPassword: firebase.signInWithEmailAndPassword,
  signOut: firebase.signOut,
}));
vi.mock('firebase/firestore', () => ({
  initializeFirestore: firebase.initializeFirestore,
  persistentLocalCache: firebase.persistentLocalCache,
  persistentMultipleTabManager: firebase.persistentMultipleTabManager,
  connectFirestoreEmulator: firebase.connectFirestoreEmulator,
  terminate: firebase.terminate,
  clearIndexedDbPersistence: firebase.clearIndexedDbPersistence,
  collection: firebase.collection,
  getDocs: firebase.getDocs,
}));

import { AuthService } from '../auth/auth.service';
import { CloudBookRepository } from '../books/cloud-book-repository';

describe('Firebase session restart', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    firebase.reset();
    localStorage.clear();
    TestBed.configureTestingModule({});
  });

  it('signs out, signs in again, and reads the cloud library', async () => {
    const auth = TestBed.inject(AuthService);
    const cloud = TestBed.inject(CloudBookRepository);
    await auth.whenReady();

    expect(await auth.signIn('reader@example.com', 'secret123')).toEqual({ ok: true });
    expect((await cloud.getAll()).map((book) => book.title)).toEqual(['Cloud Book']);

    expect(await auth.signOut()).toEqual({ ok: true });
    expect(await auth.signIn('reader@example.com', 'secret123')).toEqual({ ok: true });

    expect((await cloud.getAll()).map((book) => book.title)).toEqual(['Cloud Book']);
    expect(firebase.initializeApp).toHaveBeenCalledTimes(2);
    expect(firebase.deleteApp).toHaveBeenCalledTimes(1);
  });
});
