import { Injectable, computed, inject, signal } from '@angular/core';
import type { Auth, User } from 'firebase/auth';
import type { FirebaseClient } from '../firebase/firebase';
import { FIREBASE_LOADER } from '../firebase/firebase-loader';
import { AuthErrorKey, AuthResult, authErrorCode, mapAuthError } from './auth-errors';
import { AuthStatus, AuthUser, providerIdsOf, toAuthUser } from './auth-user';
import { deleteUserLibrary } from './delete-user-library';
import { GuestChoice } from './guest-choice';

type AuthModule = typeof import('firebase/auth');

interface AuthContext {
  readonly auth: Auth;
  readonly client: FirebaseClient;
  readonly authModule: AuthModule;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly guestChoice = inject(GuestChoice);
  private readonly loadClient = inject(FIREBASE_LOADER);
  private readyPromise?: Promise<void>;
  private registrationInFlight = false;

  readonly user = signal<AuthUser | null | undefined>(undefined);
  readonly status = computed<AuthStatus>(() => {
    const user = this.user();
    if (user === undefined) {
      return 'loading';
    }
    return user === null ? 'signed-out' : 'signed-in';
  });
  readonly isSignedIn = computed(() => this.status() === 'signed-in');
  readonly redirectError = signal<AuthErrorKey | null>(null);

  whenReady(): Promise<void> {
    this.readyPromise ??= this.initialize();
    return this.readyPromise;
  }

  clearRedirectError(): void {
    this.redirectError.set(null);
  }

  async signIn(email: string, password: string): Promise<AuthResult> {
    try {
      await this.whenReady();
      const { auth, authModule } = await this.context();
      const credential = await authModule.signInWithEmailAndPassword(
        auth,
        email.trim(),
        password,
      );
      this.applyUser(credential.user);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: mapAuthError(error) };
    }
  }

  async register(email: string, password: string, displayName?: string): Promise<AuthResult> {
    try {
      await this.whenReady();
      const { auth, authModule } = await this.context();
      this.registrationInFlight = true;
      try {
        const credential = await authModule.createUserWithEmailAndPassword(
          auth,
          email.trim(),
          password,
        );
        const user = credential.user;
        const name = displayName?.trim();
        if (name) {
          await authModule.updateProfile(user, { displayName: name });
        }
        this.applyUser(user);
        if (name) {
          this.user.set({ ...toAuthUser(user), displayName: name });
        }
        void authModule.sendEmailVerification(user).catch(() => {
          // The verification email is best effort; the account is already created.
        });
        return { ok: true };
      } finally {
        this.registrationInFlight = false;
      }
    } catch (error) {
      return { ok: false, error: mapAuthError(error) };
    }
  }

  async signInWithGoogle(): Promise<AuthResult> {
    try {
      await this.whenReady();
      const { auth, authModule } = await this.context();
      await authModule.signInWithRedirect(auth, new authModule.GoogleAuthProvider());
      return { ok: true };
    } catch (error) {
      return { ok: false, error: mapAuthError(error) };
    }
  }

  async linkGoogle(): Promise<AuthResult> {
    try {
      await this.whenReady();
      const { auth, authModule } = await this.context();
      const user = auth.currentUser;
      if (!user) {
        return { ok: false, error: 'notSignedIn' };
      }
      await authModule.linkWithRedirect(user, new authModule.GoogleAuthProvider());
      return { ok: true };
    } catch (error) {
      return { ok: false, error: mapAuthError(error) };
    }
  }

  async linkPassword(password: string): Promise<AuthResult> {
    try {
      await this.whenReady();
      const { auth, authModule } = await this.context();
      const user = auth.currentUser;
      if (!user) {
        return { ok: false, error: 'notSignedIn' };
      }
      const credential = authModule.EmailAuthProvider.credential(user.email ?? '', password);
      const result = await authModule.linkWithCredential(user, credential);
      this.applyUser(result.user);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: mapAuthError(error) };
    }
  }

  async resetPassword(email: string): Promise<AuthResult> {
    try {
      await this.whenReady();
      const { auth, authModule } = await this.context();
      await authModule.sendPasswordResetEmail(auth, email.trim());
      return { ok: true };
    } catch (error) {
      if (authErrorCode(error) === 'auth/user-not-found') {
        return { ok: true };
      }
      return { ok: false, error: mapAuthError(error) };
    }
  }

  async resendVerificationEmail(): Promise<AuthResult> {
    try {
      await this.whenReady();
      const { auth, authModule } = await this.context();
      const user = auth.currentUser;
      if (!user) {
        return { ok: false, error: 'notSignedIn' };
      }
      await authModule.sendEmailVerification(user);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: mapAuthError(error) };
    }
  }

  async refreshUser(): Promise<AuthResult> {
    try {
      await this.whenReady();
      const { auth, authModule } = await this.context();
      const user = auth.currentUser;
      if (!user) {
        return { ok: false, error: 'notSignedIn' };
      }
      await authModule.reload(user);
      this.applyUser(auth.currentUser ?? user);
      return { ok: true };
    } catch (error) {
      return { ok: false, error: mapAuthError(error) };
    }
  }

  async signOut(): Promise<AuthResult> {
    try {
      await this.whenReady();
      const { auth, client, authModule } = await this.context();
      await authModule.signOut(auth);
      this.user.set(null);
      this.guestChoice.clear();
      await client.clearLocalCache();
      return { ok: true };
    } catch (error) {
      return { ok: false, error: mapAuthError(error) };
    }
  }

  async deleteAccount(password?: string): Promise<AuthResult> {
    try {
      await this.whenReady();
      const { auth, client, authModule } = await this.context();
      const user = auth.currentUser;
      if (!user) {
        return { ok: false, error: 'notSignedIn' };
      }

      const providerIds = providerIdsOf(user);
      if (providerIds.includes('password')) {
        if (!password) {
          return { ok: false, error: 'passwordRequired' };
        }
        const credential = authModule.EmailAuthProvider.credential(user.email ?? '', password);
        await authModule.reauthenticateWithCredential(user, credential);
      } else if (providerIds.includes('google.com')) {
        await authModule.reauthenticateWithPopup(user, new authModule.GoogleAuthProvider());
      } else {
        return { ok: false, error: 'generic' };
      }

      try {
        await deleteUserLibrary(client.db, user.uid);
      } catch {
        return { ok: false, error: 'deleteFailed' };
      }

      await client.clearLocalCache();
      await authModule.deleteUser(user);
      this.user.set(null);
      this.guestChoice.clear();
      return { ok: true };
    } catch (error) {
      return { ok: false, error: mapAuthError(error) };
    }
  }

  private async initialize(): Promise<void> {
    try {
      const { auth, authModule } = await this.context();
      await new Promise<void>((resolve) => {
        let settled = false;
        const settle = () => {
          if (!settled) {
            settled = true;
            resolve();
          }
        };
        authModule.onAuthStateChanged(
          auth,
          (user) => {
            if (!this.registrationInFlight) {
              this.applyUser(user);
            }
            settle();
          },
          () => {
            this.applyUser(null);
            settle();
          },
        );
      });

      void authModule
        .getRedirectResult(auth)
        .then((result) => {
          if (result?.user) {
            this.applyUser(result.user);
          }
        })
        .catch((error: unknown) => {
          this.redirectError.set(mapAuthError(error));
        });
    } catch {
      this.applyUser(null);
    }
  }

  private async context(): Promise<AuthContext> {
    const client = await this.loadClient();
    const authModule = await import('firebase/auth');
    return { auth: client.auth, client, authModule };
  }

  private applyUser(user: User | null): void {
    if (!user) {
      this.user.set(null);
      return;
    }
    this.guestChoice.clear();
    this.user.set(toAuthUser(user));
  }
}
