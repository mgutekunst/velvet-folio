import type { FirebaseRuntimeConfig } from '../app/firebase/firebase-config';

export const environment = {
  firebase: {
    options: {
      apiKey: '',
      authDomain: '',
      projectId: '',
    },
  } satisfies FirebaseRuntimeConfig,
};
