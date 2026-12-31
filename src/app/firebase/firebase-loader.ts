import { InjectionToken } from '@angular/core';
import type { FirebaseClient } from './firebase';
import { loadFirebase } from './firebase';

export const FIREBASE_LOADER = new InjectionToken<() => Promise<FirebaseClient>>(
  'FIREBASE_LOADER',
  {
    providedIn: 'root',
    factory: () => loadFirebase,
  },
);
