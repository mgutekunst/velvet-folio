import { Component, WritableSignal, computed, inject, output, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthErrorKey } from '../auth-errors';
import { AuthService } from '../auth.service';

type WelcomeMode = 'login' | 'register' | 'reset';
type PendingAction = 'email' | 'google' | 'reset' | null;

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

@Component({
  selector: 'app-welcome-card',
  imports: [TranslocoPipe],
  templateUrl: './welcome-card.html',
})
export class WelcomeCard {
  protected readonly auth = inject(AuthService);
  readonly authenticated = output<{ registered: boolean }>();

  protected readonly mode = signal<WelcomeMode>('login');
  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly displayName = signal('');
  protected readonly resetEmail = signal('');
  protected readonly passwordVisible = signal(false);
  protected readonly pending = signal<PendingAction>(null);
  protected readonly resetSent = signal(false);
  protected readonly error = signal<AuthErrorKey | null>(null);

  protected readonly busy = computed(() => this.pending() !== null);
  protected readonly displayError = computed(() => this.error() ?? this.auth.redirectError());
  protected readonly googleLabel = computed(() =>
    this.pending() === 'google' ? 'auth.googlePending' : 'auth.google',
  );
  protected readonly submitLabel = computed(() => {
    if (this.pending() === 'email') {
      return 'auth.submitting';
    }
    return this.mode() === 'register' ? 'auth.submitRegister' : 'auth.submitLogin';
  });
  protected readonly resetSubmitLabel = computed(() =>
    this.pending() === 'reset' ? 'auth.reset.submitting' : 'auth.reset.submit',
  );

  protected onInput(target: WritableSignal<string>, event: Event): void {
    target.set((event.target as HTMLInputElement).value);
  }

  protected setMode(mode: 'login' | 'register'): void {
    if (this.busy() || this.mode() === mode) {
      return;
    }
    this.mode.set(mode);
    this.error.set(null);
    this.auth.clearRedirectError();
  }

  protected openReset(): void {
    if (this.busy()) {
      return;
    }
    this.resetEmail.set(this.email());
    this.resetSent.set(false);
    this.error.set(null);
    this.auth.clearRedirectError();
    this.mode.set('reset');
  }

  protected backToLogin(): void {
    if (this.busy()) {
      return;
    }
    this.resetSent.set(false);
    this.error.set(null);
    this.mode.set('login');
  }

  protected togglePassword(): void {
    this.passwordVisible.update((visible) => !visible);
  }

  protected async continueWithGoogle(): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.error.set(null);
    this.auth.clearRedirectError();
    this.pending.set('google');
    try {
      const result = await this.auth.signInWithGoogle();
      if (!result.ok) {
        this.error.set(result.error);
      }
    } finally {
      this.pending.set(null);
    }
  }

  protected async submit(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (this.busy()) {
      return;
    }
    this.error.set(null);
    this.auth.clearRedirectError();

    if (this.mode() === 'reset') {
      await this.sendReset();
      return;
    }

    const email = this.email().trim();
    const emailError = this.validateEmail(email);
    if (emailError) {
      this.error.set(emailError);
      return;
    }

    const password = this.password();
    if (this.mode() === 'register') {
      if (!password) {
        this.error.set('passwordRequired');
        return;
      }
      if (password.length < 6) {
        this.error.set('weakPassword');
        return;
      }
    } else if (!password) {
      this.error.set('passwordRequired');
      return;
    }

    const registered = this.mode() === 'register';
    this.pending.set('email');
    try {
      const result = registered
        ? await this.auth.register(email, password, this.displayName().trim() || undefined)
        : await this.auth.signIn(email, password);
      if (result.ok) {
        this.authenticated.emit({ registered });
      } else {
        this.error.set(result.error);
      }
    } finally {
      this.pending.set(null);
    }
  }

  private async sendReset(): Promise<void> {
    const email = this.resetEmail().trim();
    const emailError = this.validateEmail(email);
    if (emailError) {
      this.error.set(emailError);
      return;
    }
    this.pending.set('reset');
    try {
      const result = await this.auth.resetPassword(email);
      if (result.ok) {
        this.error.set(null);
        this.resetSent.set(true);
      } else {
        this.error.set(result.error);
      }
    } finally {
      this.pending.set(null);
    }
  }

  private validateEmail(email: string): AuthErrorKey | null {
    if (!email) {
      return 'emailRequired';
    }
    return isValidEmail(email) ? null : 'invalidEmail';
  }
}
