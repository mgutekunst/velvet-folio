import type { FirebaseOptions } from 'firebase/app';

export interface FirebaseEmulatorConfig {
  readonly authUrl: string;
  readonly firestoreHost: string;
  readonly firestorePort: number;
}

export interface FirebaseRuntimeConfig {
  readonly options: FirebaseOptions;
  readonly emulators?: FirebaseEmulatorConfig;
}
