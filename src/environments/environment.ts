import type { FirebaseRuntimeConfig } from '../app/firebase/firebase-config';

export const environment = {
  firebase: {
    options: {
      apiKey: 'demo-api-key',
      authDomain: 'demo-velvet-folio.firebaseapp.com',
      projectId: 'demo-velvet-folio',
    },
    emulators: {
      authUrl: 'http://127.0.0.1:9099',
      firestoreHost: '127.0.0.1',
      firestorePort: 8080,
    },
  } satisfies FirebaseRuntimeConfig,
};
