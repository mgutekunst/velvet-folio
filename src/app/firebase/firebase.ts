import type { FirebaseApp } from 'firebase/app';
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import { environment } from '../../environments/environment';
import type { FirebaseRuntimeConfig } from './firebase-config';

export interface FirebaseClient {
  readonly app: FirebaseApp;
  readonly auth: Auth;
  readonly db: Firestore;
  clearLocalCache(): Promise<void>;
}

export async function initializeFirebase(config: FirebaseRuntimeConfig): Promise<FirebaseClient> {
  const [
    { initializeApp, deleteApp },
    { connectAuthEmulator, getAuth },
    {
      connectFirestoreEmulator,
      initializeFirestore,
      persistentLocalCache,
      persistentMultipleTabManager,
    },
  ] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
    import('firebase/firestore'),
  ]);

  const app = initializeApp(config.options);
  const auth = getAuth(app);
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
    ignoreUndefinedProperties: true,
  });

  if (config.emulators) {
    connectAuthEmulator(auth, config.emulators.authUrl, { disableWarnings: true });
    connectFirestoreEmulator(db, config.emulators.firestoreHost, config.emulators.firestorePort);
  }

  const clearLocalCache = async (): Promise<void> => {
    const { terminate, clearIndexedDbPersistence } = await import('firebase/firestore');
    await terminate(db);
    try {
      await clearIndexedDbPersistence(db);
    } finally {
      await deleteApp(app);
    }
  };

  return { app, auth, db, clearLocalCache };
}

let clientPromise: Promise<FirebaseClient> | undefined;

export function loadFirebase(): Promise<FirebaseClient> {
  if (!clientPromise) {
    const initialized = initializeFirebase(environment.firebase).then((client) => ({
      ...client,
      clearLocalCache: async () => {
        try {
          await client.clearLocalCache();
        } finally {
          if (clientPromise === initialized) {
            clientPromise = undefined;
          }
        }
      },
    }));
    clientPromise = initialized;
  }
  return clientPromise;
}
