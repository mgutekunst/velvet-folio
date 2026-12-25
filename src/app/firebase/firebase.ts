import type { FirebaseApp } from 'firebase/app';
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import { environment } from '../../environments/environment';
import type { FirebaseRuntimeConfig } from './firebase-config';

export interface FirebaseClient {
  readonly app: FirebaseApp;
  readonly auth: Auth;
  readonly db: Firestore;
}

export async function initializeFirebase(config: FirebaseRuntimeConfig): Promise<FirebaseClient> {
  const [
    { initializeApp },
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

  return { app, auth, db };
}

let clientPromise: Promise<FirebaseClient> | undefined;

export function loadFirebase(): Promise<FirebaseClient> {
  clientPromise ??= initializeFirebase(environment.firebase);
  return clientPromise;
}
