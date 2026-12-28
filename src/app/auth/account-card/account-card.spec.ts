import { WritableSignal, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTranslocoMessageformat } from '@jsverse/transloco-messageformat';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalLibraryLinkService } from '../../books/local-library-link.service';
import { AuthErrorKey, AuthResult } from '../auth-errors';
import { AuthService } from '../auth.service';
import { AuthUser } from '../auth-user';
import { AccountCard } from './account-card';

const translation = {
  books: {
    link: {
      title:
        '{count, plural, one {# book is saved on this device} other {# books are saved on this device}}',
      description:
        'Add them to your account to sync them across your devices. They stay in this browser until the transfer finishes.',
      add: 'Add to account',
      adding: 'Adding books…',
      dismiss: 'Not now',
      error:
        'Your local books could not be added. They are still on this device; please try again.',
    },
  },
  auth: {
    errors: {
      passwordRequired: 'Password is required.',
      weakPassword: 'Password is too weak.',
      invalidCredentials: 'Email or password is wrong.',
      providerAlreadyLinked: 'This sign-in method is already linked.',
      linkedOtherProvider: 'Email is linked to another sign-in method.',
      tooManyRequests: 'Too many attempts. Please try again.',
      network: 'No connection to the sign-in service.',
      requiresRecentLogin: 'Please sign in again before making this change.',
      notSignedIn: 'You are not signed in.',
      deleteFailed:
        'Your library could not be deleted from the cloud. Your account was not deleted.',
      generic: 'Something went wrong.',
    },
    account: {
      eyebrow: 'Your account',
      noName: 'Velvet Folio reader',
      linked: 'Linked',
      signOut: 'Sign out',
      signingOut: 'Signing out…',
      providers: {
        label: 'Sign-in methods',
        google: 'Google',
        password: 'Email & password',
      },
      verification: {
        title: 'Verify your email address',
        description: 'We sent a confirmation email to {{email}}. Confirm it to continue.',
        resend: 'Resend email',
        resending: 'Sending…',
        check: 'Check again',
        checking: 'Checking…',
        sent: 'Confirmation email sent again.',
        verified: 'Your email address is verified.',
      },
      methods: {
        title: 'Sign-in methods',
        linkGoogle: 'Link Google',
        linkingGoogle: 'Redirecting to Google…',
        addPasswordLabel: 'Add a password',
        addPasswordPlaceholder: 'At least 6 characters',
        addPasswordButton: 'Add password',
        addingPassword: 'Adding…',
        passwordLinked: 'Password added.',
      },
      delete: {
        title: 'Delete account',
        description: 'Deletes your account and everything stored in it.',
        action: 'Delete account',
        confirmTitle: 'Delete account?',
        confirmDescription:
          'All books and covers will be deleted. Enter your password to confirm.',
        confirmDescriptionGoogle:
          'All books and covers will be deleted. Confirm with Google to continue.',
        passwordLabel: 'Current password',
        confirm: 'Delete permanently',
        deleting: 'Deleting account…',
        cancel: 'Cancel',
      },
    },
  },
};

interface MockAuth {
  readonly user: WritableSignal<AuthUser | null | undefined>;
  readonly redirectError: WritableSignal<AuthErrorKey | null>;
  readonly clearRedirectError: ReturnType<typeof vi.fn>;
  readonly resendVerificationEmail: ReturnType<typeof vi.fn>;
  readonly refreshUser: ReturnType<typeof vi.fn>;
  readonly linkGoogle: ReturnType<typeof vi.fn>;
  readonly linkPassword: ReturnType<typeof vi.fn>;
  readonly signOut: ReturnType<typeof vi.fn>;
  readonly deleteAccount: ReturnType<typeof vi.fn>;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

function makeUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    uid: 'reader-1',
    email: 'reader@example.com',
    emailVerified: true,
    displayName: 'Nele',
    photoURL: null,
    providerIds: ['password'],
    ...overrides,
  };
}

function buttonByText(root: HTMLElement, text: string): HTMLButtonElement {
  const button = Array.from(root.querySelectorAll('button')).find((candidate) =>
    candidate.textContent?.replace(/\s+/g, ' ').trim().includes(text),
  );
  if (!button) {
    throw new Error(`No button containing "${text}"`);
  }
  return button;
}

function hasButton(root: HTMLElement, text: string): boolean {
  return Array.from(root.querySelectorAll('button')).some((candidate) =>
    candidate.textContent?.replace(/\s+/g, ' ').trim().includes(text),
  );
}

function setValue(fixture: ComponentFixture<AccountCard>, selector: string, value: string): void {
  const field = fixture.nativeElement.querySelector(selector) as HTMLInputElement;
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  fixture.detectChanges();
}

function submitAddPassword(fixture: ComponentFixture<AccountCard>): void {
  const field = fixture.nativeElement.querySelector('#account-password') as HTMLInputElement;
  field.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  fixture.detectChanges();
}

function submitDelete(fixture: ComponentFixture<AccountCard>): void {
  const form = fixture.nativeElement.querySelector(
    'section[aria-labelledby="delete-heading"] form',
  ) as HTMLFormElement;
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  fixture.detectChanges();
}

async function flush(fixture: ComponentFixture<AccountCard>): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  fixture.detectChanges();
}

function alertText(fixture: ComponentFixture<AccountCard>): string | null {
  const alert = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement | null;
  return alert ? alert.textContent!.replace(/\s+/g, ' ').trim() : null;
}

interface MockLinker {
  readonly localBookCount: WritableSignal<number>;
  readonly hasLocalBooks: WritableSignal<boolean>;
  readonly shouldOffer: WritableSignal<boolean>;
  readonly linking: WritableSignal<boolean>;
  readonly error: WritableSignal<boolean>;
  readonly linkLocalBooks: ReturnType<typeof vi.fn>;
  readonly dismissOffer: ReturnType<typeof vi.fn>;
}

describe('AccountCard', () => {
  let auth: MockAuth;
  let linker: MockLinker;
  let router: { navigate: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    linker = {
      localBookCount: signal(0),
      hasLocalBooks: signal(false),
      shouldOffer: signal(false),
      linking: signal(false),
      error: signal(false),
      linkLocalBooks: vi.fn(async () => true),
      dismissOffer: vi.fn(),
    };
    const redirectError = signal<AuthErrorKey | null>(null);
    auth = {
      user: signal<AuthUser | null | undefined>(null),
      redirectError,
      clearRedirectError: vi.fn(() => redirectError.set(null)),
      resendVerificationEmail: vi.fn(),
      refreshUser: vi.fn(),
      linkGoogle: vi.fn(),
      linkPassword: vi.fn(),
      signOut: vi.fn(),
      deleteAccount: vi.fn(),
    };
    router = { navigate: vi.fn().mockResolvedValue(true) };

    await TestBed.configureTestingModule({
      imports: [
        AccountCard,
        TranslocoTestingModule.forRoot({
          langs: { en: translation },
          translocoConfig: {
            availableLangs: ['en'],
            defaultLang: 'en',
          },
        }),
      ],
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: LocalLibraryLinkService, useValue: linker },
        { provide: Router, useValue: router },
        provideTranslocoMessageformat({ locales: ['en'] }),
      ],
    }).compileComponents();
  });

  function create(user: AuthUser = makeUser()): ComponentFixture<AccountCard> {
    auth.user.set(user);
    const fixture = TestBed.createComponent(AccountCard);
    fixture.detectChanges();
    return fixture;
  }

  it('shows the reader identity, avatar, and linked provider badges', () => {
    const fixture = create(
      makeUser({
        emailVerified: true,
        photoURL: 'https://example.com/nele.jpg',
        providerIds: ['google.com', 'password'],
      }),
    );
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('#account-heading')?.textContent?.trim()).toBe('Nele');
    expect(root.textContent).toContain('reader@example.com');
    expect(root.querySelector('img')?.getAttribute('src')).toBe(
      'https://example.com/nele.jpg',
    );

    const badges = Array.from(root.querySelectorAll('[role="listitem"]'));
    expect(badges).toHaveLength(2);
    expect(badges[0].textContent).toContain('Google');
    expect(badges[1].textContent).toContain('Email & password');
    expect(
      root.querySelector('[role="list"]')?.getAttribute('aria-label'),
    ).toBe('Sign-in methods');

    expect(root.querySelector('#verify-heading')).toBeNull();
    expect(hasButton(root, 'Link Google')).toBe(false);
    expect(root.querySelector('#account-password')).toBeNull();
    expect(root.textContent).toContain('Linked');
    buttonByText(root, 'Sign out');
    buttonByText(root, 'Delete account');
  });

  it('falls back for missing display name, email, and avatar', () => {
    const fixture = create(
      makeUser({
        email: null,
        displayName: null,
        photoURL: null,
        emailVerified: true,
        providerIds: ['google.com'],
      }),
    );
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('#account-heading')?.textContent?.trim()).toBe(
      'Velvet Folio reader',
    );
    expect(root.querySelector('img')?.getAttribute('src')).toBe(
      '/images/brand/reader-profile.jpg',
    );
    expect(root.querySelector('#verify-heading')).toBeNull();
  });

  it('asks unverified readers to verify, resends mail, reports errors, and refreshes status', async () => {
    const fixture = create(makeUser({ emailVerified: false }));
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('#verify-heading')).toBeTruthy();
    expect(root.textContent).toContain('reader@example.com');

    auth.resendVerificationEmail.mockResolvedValue({ ok: true });
    buttonByText(root, 'Resend email').click();
    await flush(fixture);

    expect(auth.resendVerificationEmail).toHaveBeenCalledTimes(1);
    expect(root.textContent).toContain('Confirmation email sent again.');

    auth.resendVerificationEmail.mockResolvedValue({
      ok: false,
      error: 'tooManyRequests',
    });
    buttonByText(root, 'Resend email').click();
    await flush(fixture);
    expect(alertText(fixture)).toBe('Too many attempts. Please try again.');

    auth.refreshUser.mockImplementation(async () => {
      auth.user.set(makeUser({ emailVerified: true }));
      return { ok: true };
    });
    buttonByText(root, 'Check again').click();
    await flush(fixture);

    expect(auth.refreshUser).toHaveBeenCalledTimes(1);
    expect(root.querySelector('#verify-heading')).toBeNull();
    expect(root.textContent).toContain('Your email address is verified.');
    expect(alertText(fixture)).toBeNull();
  });

  it('keeps the verification prompt when checking fails', async () => {
    const fixture = create(makeUser({ emailVerified: false }));
    auth.refreshUser.mockResolvedValue({ ok: false, error: 'network' });

    buttonByText(fixture.nativeElement as HTMLElement, 'Check again').click();
    await flush(fixture);

    expect(alertText(fixture)).toBe('No connection to the sign-in service.');
    expect((fixture.nativeElement as HTMLElement).querySelector('#verify-heading')).toBeTruthy();
  });

  it('links Google, clears redirect errors, and maps link failures', async () => {
    auth.redirectError.set('linkedOtherProvider');
    auth.linkGoogle.mockResolvedValue({ ok: true });
    const fixture = create(makeUser({ providerIds: ['password'] }));
    const root = fixture.nativeElement as HTMLElement;

    expect(alertText(fixture)).toBe('Email is linked to another sign-in method.');

    buttonByText(root, 'Link Google').click();
    await flush(fixture);

    expect(auth.clearRedirectError).toHaveBeenCalledTimes(1);
    expect(auth.linkGoogle).toHaveBeenCalledTimes(1);
    expect(alertText(fixture)).toBeNull();
    expect(root.textContent).toContain('Redirecting to Google…');

    auth.linkGoogle.mockResolvedValue({ ok: false, error: 'providerAlreadyLinked' });
    buttonByText(root, 'Link Google').click();
    await flush(fixture);
    expect(alertText(fixture)).toBe('This sign-in method is already linked.');
  });

  it('adds a password to a Google-only account after client validation', async () => {
    const fixture = create(makeUser({ providerIds: ['google.com'] }));
    const root = fixture.nativeElement as HTMLElement;

    expect(hasButton(root, 'Link Google')).toBe(false);
    expect(root.querySelector('#account-password')).toBeTruthy();

    submitAddPassword(fixture);
    expect(alertText(fixture)).toBe('Password is required.');
    expect(auth.linkPassword).not.toHaveBeenCalled();

    setValue(fixture, '#account-password', '12345');
    submitAddPassword(fixture);
    expect(alertText(fixture)).toBe('Password is too weak.');
    expect(auth.linkPassword).not.toHaveBeenCalled();

    auth.linkPassword.mockResolvedValue({ ok: true });
    setValue(fixture, '#account-password', 'secret123');
    submitAddPassword(fixture);
    await flush(fixture);

    expect(auth.linkPassword).toHaveBeenCalledWith('secret123');
    expect(root.textContent).toContain('Password added.');
    expect((root.querySelector('#account-password') as HTMLInputElement).value).toBe('');
  });

  it('disables account actions while a password link request is pending', async () => {
    const pending = deferred<AuthResult>();
    auth.linkPassword.mockReturnValue(pending.promise);
    const fixture = create(makeUser({ providerIds: ['google.com'] }));
    const root = fixture.nativeElement as HTMLElement;

    setValue(fixture, '#account-password', 'secret123');
    submitAddPassword(fixture);

    expect(buttonByText(root, 'Adding…').disabled).toBe(true);
    expect(buttonByText(root, 'Sign out').disabled).toBe(true);
    expect(buttonByText(root, 'Delete account').disabled).toBe(true);
    expect((root.querySelector('#account-password') as HTMLInputElement).disabled).toBe(true);

    pending.resolve({ ok: true });
    await flush(fixture);
    expect(root.textContent).toContain('Password added.');
  });

  it('maps password link failures without clearing the entered password', async () => {
    auth.linkPassword.mockResolvedValue({ ok: false, error: 'providerAlreadyLinked' });
    const fixture = create(makeUser({ providerIds: ['google.com'] }));

    setValue(fixture, '#account-password', 'secret123');
    submitAddPassword(fixture);
    await flush(fixture);

    expect(alertText(fixture)).toBe('This sign-in method is already linked.');
    expect((fixture.nativeElement as HTMLElement).querySelector('#account-password')).toHaveProperty(
      'value',
      'secret123',
    );
  });

  it('signs out and navigates to welcome', async () => {
    auth.signOut.mockResolvedValue({ ok: true });
    const fixture = create();

    buttonByText(fixture.nativeElement as HTMLElement, 'Sign out').click();
    await flush(fixture);

    expect(auth.signOut).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith(['/welcome']);
  });

  it('keeps the reader on the account page when sign-out fails', async () => {
    auth.signOut.mockResolvedValue({ ok: false, error: 'network' });
    const fixture = create();

    buttonByText(fixture.nativeElement as HTMLElement, 'Sign out').click();
    await flush(fixture);

    expect(alertText(fixture)).toBe('No connection to the sign-in service.');
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('confirms account deletion with the current password and shows pending state', async () => {
    const pending = deferred<AuthResult>();
    auth.deleteAccount.mockReturnValue(pending.promise);
    const fixture = create(makeUser({ providerIds: ['password'] }));
    const root = fixture.nativeElement as HTMLElement;

    buttonByText(root, 'Delete account').click();
    fixture.detectChanges();

    expect(root.textContent).toContain('Delete account?');
    expect(root.textContent).toContain('Enter your password to confirm.');
    const password = root.querySelector('#account-delete-password') as HTMLInputElement;
    expect(password).toBeTruthy();

    submitDelete(fixture);
    expect(alertText(fixture)).toBe('Password is required.');
    expect(auth.deleteAccount).not.toHaveBeenCalled();

    setValue(fixture, '#account-delete-password', 'secret123');
    submitDelete(fixture);

    expect(alertText(fixture)).toBeNull();
    expect(buttonByText(root, 'Deleting account…').disabled).toBe(true);
    expect(buttonByText(root, 'Cancel').disabled).toBe(true);
    expect((root.querySelector('#account-delete-password') as HTMLInputElement).disabled).toBe(true);

    pending.resolve({ ok: true });
    await flush(fixture);

    expect(auth.deleteAccount).toHaveBeenCalledWith('secret123');
    expect(router.navigate).toHaveBeenCalledWith(['/welcome']);
  });

  it('cancels account deletion without calling the service', () => {
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    buttonByText(root, 'Delete account').click();
    fixture.detectChanges();
    expect(root.querySelector('#account-delete-password')).toBeTruthy();

    buttonByText(root, 'Cancel').click();
    fixture.detectChanges();

    expect(root.querySelector('#account-delete-password')).toBeNull();
    expect(hasButton(root, 'Delete account')).toBe(true);
    expect(auth.deleteAccount).not.toHaveBeenCalled();
  });

  it('confirms Google-only account deletion through Google without a password field', async () => {
    auth.deleteAccount.mockResolvedValue({ ok: true });
    const fixture = create(makeUser({ providerIds: ['google.com'] }));
    const root = fixture.nativeElement as HTMLElement;

    buttonByText(root, 'Delete account').click();
    fixture.detectChanges();

    expect(root.querySelector('#account-delete-password')).toBeNull();
    expect(root.textContent).toContain('Confirm with Google to continue.');

    submitDelete(fixture);
    await flush(fixture);

    expect(auth.deleteAccount).toHaveBeenCalledWith(undefined);
    expect(router.navigate).toHaveBeenCalledWith(['/welcome']);
  });

  it('hides the local books section when there are no local books', () => {
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('section[aria-labelledby="local-books-heading"]')).toBeNull();
    expect(hasButton(root, 'Add to account')).toBe(false);
  });

  it('retries adding local books from the account page even after the offer is dismissed', () => {
    linker.localBookCount.set(2);
    linker.hasLocalBooks.set(true);
    linker.shouldOffer.set(false);
    const fixture = create(makeUser());
    const root = fixture.nativeElement as HTMLElement;

    const section = root.querySelector('section[aria-labelledby="local-books-heading"]');
    expect(section).toBeTruthy();
    expect(root.querySelector('#local-books-heading')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      '2 books are saved on this device',
    );
    expect(section?.textContent).toContain(
      'Add them to your account to sync them across your devices. They stay in this browser until the transfer finishes.',
    );

    buttonByText(root, 'Add to account').click();

    expect(linker.linkLocalBooks).toHaveBeenCalledTimes(1);
  });

  it('shows a local books failure alert, disables retry while linking, and retries', () => {
    linker.localBookCount.set(1);
    linker.hasLocalBooks.set(true);
    linker.error.set(true);
    linker.linking.set(true);
    const fixture = create(makeUser());
    const root = fixture.nativeElement as HTMLElement;

    expect(alertText(fixture)).toBe(
      'Your local books could not be added. They are still on this device; please try again.',
    );
    expect(
      root.querySelector('#local-books-heading')?.textContent?.replace(/\s+/g, ' ').trim(),
    ).toBe('1 book is saved on this device');
    const adding = buttonByText(root, 'Adding books…');
    expect(adding.disabled).toBe(true);

    linker.linking.set(false);
    fixture.detectChanges();

    const retry = buttonByText(root, 'Add to account');
    expect(retry.disabled).toBe(false);
    retry.click();
    expect(linker.linkLocalBooks).toHaveBeenCalledTimes(1);
  });

  it('surfaces deletion failures and keeps the confirmation open', async () => {
    auth.deleteAccount.mockResolvedValue({ ok: false, error: 'deleteFailed' });
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    buttonByText(root, 'Delete account').click();
    fixture.detectChanges();
    setValue(fixture, '#account-delete-password', 'secret123');
    submitDelete(fixture);
    await flush(fixture);

    expect(alertText(fixture)).toBe(
      'Your library could not be deleted from the cloud. Your account was not deleted.',
    );
    expect(root.querySelector('section[aria-labelledby="delete-heading"] form')).toBeTruthy();
    expect(router.navigate).not.toHaveBeenCalled();

    auth.deleteAccount.mockResolvedValue({ ok: false, error: 'invalidCredentials' });
    submitDelete(fixture);
    await flush(fixture);
    expect(alertText(fixture)).toBe('Email or password is wrong.');
    expect(router.navigate).not.toHaveBeenCalled();
  });
});
