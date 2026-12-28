import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalLibraryLinkService } from '../../books/local-library-link.service';
import { AuthErrorKey } from '../auth-errors';
import { AuthService } from '../auth.service';
import { AuthUser } from '../auth-user';

type PendingAction =
  | 'resend'
  | 'check'
  | 'link-google'
  | 'link-password'
  | 'sign-out'
  | 'delete'
  | null;

@Component({
  selector: 'app-account-card',
  imports: [TranslocoPipe],
  templateUrl: './account-card.html',
})
export class AccountCard {
  protected readonly auth = inject(AuthService);
  protected readonly linker = inject(LocalLibraryLinkService);
  private readonly router = inject(Router);

  protected readonly user = computed(() => this.auth.user() ?? null);
  protected readonly pending = signal<PendingAction>(null);
  protected readonly verifyMessage = signal<'sent' | 'verified' | null>(null);
  protected readonly verifyError = signal<AuthErrorKey | null>(null);
  protected readonly linkError = signal<AuthErrorKey | null>(null);
  protected readonly linkMessage = signal<'passwordLinked' | 'linkingGoogle' | null>(null);
  protected readonly password = signal('');
  protected readonly accountError = signal<AuthErrorKey | null>(null);
  protected readonly confirmingDelete = signal(false);
  protected readonly deletePassword = signal('');
  protected readonly deleteError = signal<AuthErrorKey | null>(null);

  protected readonly busy = computed(() => this.pending() !== null);
  protected readonly linkDisplayError = computed(
    () => this.linkError() ?? this.auth.redirectError(),
  );

  protected hasProvider(user: AuthUser, providerId: string): boolean {
    return user.providerIds.includes(providerId);
  }

  protected providerLabelKey(providerId: string): string {
    if (providerId === 'google.com') {
      return 'auth.account.providers.google';
    }
    if (providerId === 'password') {
      return 'auth.account.providers.password';
    }
    return providerId;
  }

  protected onPassword(event: Event): void {
    this.password.set((event.target as HTMLInputElement).value);
  }

  protected onDeletePassword(event: Event): void {
    this.deletePassword.set((event.target as HTMLInputElement).value);
  }

  protected addLocalBooks(): void {
    void this.linker.linkLocalBooks();
  }

  protected async resendVerification(): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.verifyError.set(null);
    this.verifyMessage.set(null);
    this.pending.set('resend');
    try {
      const result = await this.auth.resendVerificationEmail();
      if (result.ok) {
        this.verifyMessage.set('sent');
      } else {
        this.verifyError.set(result.error);
      }
    } finally {
      this.pending.set(null);
    }
  }

  protected async checkVerification(): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.verifyError.set(null);
    this.verifyMessage.set(null);
    this.pending.set('check');
    try {
      const result = await this.auth.refreshUser();
      if (!result.ok) {
        this.verifyError.set(result.error);
      } else if (this.user()?.emailVerified) {
        this.verifyMessage.set('verified');
      }
    } finally {
      this.pending.set(null);
    }
  }

  protected async linkGoogle(): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.linkError.set(null);
    this.linkMessage.set(null);
    this.auth.clearRedirectError();
    this.pending.set('link-google');
    try {
      const result = await this.auth.linkGoogle();
      if (result.ok) {
        this.linkMessage.set('linkingGoogle');
      } else {
        this.linkError.set(result.error);
      }
    } finally {
      this.pending.set(null);
    }
  }

  protected async linkPassword(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (this.busy()) {
      return;
    }
    this.linkError.set(null);
    this.linkMessage.set(null);
    this.auth.clearRedirectError();
    const password = this.password();
    if (!password) {
      this.linkError.set('passwordRequired');
      return;
    }
    if (password.length < 6) {
      this.linkError.set('weakPassword');
      return;
    }
    this.pending.set('link-password');
    try {
      const result = await this.auth.linkPassword(password);
      if (result.ok) {
        this.password.set('');
        this.linkMessage.set('passwordLinked');
      } else {
        this.linkError.set(result.error);
      }
    } finally {
      this.pending.set(null);
    }
  }

  protected async signOut(): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.accountError.set(null);
    this.pending.set('sign-out');
    try {
      const result = await this.auth.signOut();
      if (result.ok) {
        await this.router.navigate(['/welcome']);
      } else {
        this.accountError.set(result.error);
      }
    } finally {
      this.pending.set(null);
    }
  }

  protected startDelete(): void {
    if (this.busy()) {
      return;
    }
    this.deletePassword.set('');
    this.deleteError.set(null);
    this.confirmingDelete.set(true);
  }

  protected cancelDelete(): void {
    if (this.busy()) {
      return;
    }
    this.confirmingDelete.set(false);
    this.deletePassword.set('');
    this.deleteError.set(null);
  }

  protected async confirmDelete(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    if (this.busy()) {
      return;
    }
    const user = this.user();
    if (!user) {
      return;
    }
    this.deleteError.set(null);
    const hasPassword = this.hasProvider(user, 'password');
    if (hasPassword && !this.deletePassword()) {
      this.deleteError.set('passwordRequired');
      return;
    }
    this.pending.set('delete');
    try {
      const result = await this.auth.deleteAccount(
        hasPassword ? this.deletePassword() : undefined,
      );
      if (result.ok) {
        await this.router.navigate(['/welcome']);
      } else {
        this.deleteError.set(result.error);
      }
    } finally {
      this.pending.set(null);
    }
  }
}
