import { ComponentFixture, TestBed } from '@angular/core/testing';
import { WritableSignal, signal } from '@angular/core';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthErrorKey, AuthResult } from '../auth-errors';
import { AuthService } from '../auth.service';
import { WelcomeCard } from './welcome-card';

const translation = {
  auth: {
    errors: {
      emailRequired: 'Email is required.',
      invalidEmail: 'Enter a valid email.',
      passwordRequired: 'Password is required.',
      weakPassword: 'Password is too weak.',
      invalidCredentials: 'Email or password is wrong.',
      emailAlreadyInUse: 'Email already in use.',
      linkedOtherProvider: 'Email is linked to another sign-in method.',
      popupClosed: 'The sign-in window was closed. Please try again.',
      tooManyRequests: 'Too many attempts. Please try again.',
      generic: 'Something went wrong.',
    },
    tabLogin: 'Sign in',
    tabRegister: 'Create account',
    modeLabel: 'Sign in or register mode',
    google: 'Continue with Google',
    googlePending: 'Redirecting to Google…',
    divider: 'or with email',
    displayNameLabel: 'Your name',
    displayNameHint: 'shown on your account',
    displayNamePlaceholder: 'e.g. Nele',
    emailLabel: 'Email address',
    emailPlaceholder: 'you@example.com',
    passwordLabel: 'Password',
    passwordPlaceholder: '••••••••',
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    forgotPassword: 'Forgot password?',
    submitLogin: 'Sign in now',
    submitRegister: 'Create account now',
    submitting: 'Please wait…',
    reset: {
      title: 'Reset password',
      description: 'Enter your email and we will send a link.',
      submit: 'Send reset link',
      submitting: 'Sending…',
      sentTitle: 'Check your inbox',
      sentDescription: 'If an account exists for {{email}}, a reset link is on its way.',
      backToLogin: 'Back to sign in',
    },
  },
};

interface MockAuth {
  readonly redirectError: WritableSignal<AuthErrorKey | null>;
  readonly clearRedirectError: ReturnType<typeof vi.fn>;
  readonly signIn: ReturnType<typeof vi.fn>;
  readonly register: ReturnType<typeof vi.fn>;
  readonly signInWithGoogle: ReturnType<typeof vi.fn>;
  readonly resetPassword: ReturnType<typeof vi.fn>;
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

function segmentButton(root: HTMLElement, label: string): HTMLButtonElement {
  const button = Array.from(root.querySelectorAll('[role="group"] button')).find(
    (candidate) => candidate.textContent?.trim() === label,
  );
  if (!button) {
    throw new Error(`No mode button "${label}"`);
  }
  return button as HTMLButtonElement;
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

function setValue(fixture: ComponentFixture<WelcomeCard>, selector: string, value: string): void {
  const field = fixture.nativeElement.querySelector(selector) as HTMLInputElement;
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  fixture.detectChanges();
}

function submitForm(fixture: ComponentFixture<WelcomeCard>): void {
  const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  fixture.detectChanges();
}

async function flush(fixture: ComponentFixture<WelcomeCard>): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  fixture.detectChanges();
}

function alertText(fixture: ComponentFixture<WelcomeCard>): string | null {
  const alert = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement | null;
  return alert ? alert.textContent!.replace(/\s+/g, ' ').trim() : null;
}

describe('WelcomeCard', () => {
  let auth: MockAuth;
  let emitted: Array<{ registered: boolean }>;

  beforeEach(async () => {
    const redirectError = signal<AuthErrorKey | null>(null);
    auth = {
      redirectError,
      clearRedirectError: vi.fn(() => redirectError.set(null)),
      signIn: vi.fn(),
      register: vi.fn(),
      signInWithGoogle: vi.fn(),
      resetPassword: vi.fn(),
    };
    emitted = [];

    await TestBed.configureTestingModule({
      imports: [
        WelcomeCard,
        TranslocoTestingModule.forRoot({
          langs: { en: translation },
          translocoConfig: {
            availableLangs: ['en'],
            defaultLang: 'en',
          },
        }),
      ],
      providers: [{ provide: AuthService, useValue: auth }],
    }).compileComponents();
  });

  function create(): ComponentFixture<WelcomeCard> {
    const fixture = TestBed.createComponent(WelcomeCard);
    fixture.componentInstance.authenticated.subscribe((event) => emitted.push(event));
    fixture.detectChanges();
    return fixture;
  }

  it('renders the login form by default with accessible controls', () => {
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;
    const segments = Array.from(
      root.querySelectorAll('[role="group"] button'),
    ) as HTMLButtonElement[];

    expect(segments).toHaveLength(2);
    expect(segments[0].textContent?.trim()).toBe('Sign in');
    expect(segments[0].getAttribute('aria-pressed')).toBe('true');
    expect(segments[1].textContent?.trim()).toBe('Create account');
    expect(segments[1].getAttribute('aria-pressed')).toBe('false');
    expect(root.querySelector('[role="group"]')?.getAttribute('aria-label')).toBe(
      'Sign in or register mode',
    );

    expect(root.querySelector('#welcome-name')).toBeNull();
    const email = root.querySelector('#welcome-email') as HTMLInputElement;
    expect(email.type).toBe('email');
    expect(email.getAttribute('autocomplete')).toBe('email');
    const password = root.querySelector('#welcome-password') as HTMLInputElement;
    expect(password.type).toBe('password');
    expect(password.getAttribute('autocomplete')).toBe('current-password');

    buttonByText(root, 'Forgot password?');
    buttonByText(root, 'Sign in now');
    expect(buttonByText(root, 'Continue with Google').querySelector('svg')).toBeTruthy();
    expect(root.textContent).toContain('or with email');
  });

  it('switches to registration mode and back', () => {
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    segmentButton(root, 'Create account').click();
    fixture.detectChanges();

    expect(auth.clearRedirectError).toHaveBeenCalledTimes(1);
    const name = root.querySelector('#welcome-name') as HTMLInputElement;
    expect(name.type).toBe('text');
    expect(name.getAttribute('autocomplete')).toBe('nickname');
    expect((root.querySelector('#welcome-password') as HTMLInputElement).getAttribute('autocomplete')).toBe(
      'new-password',
    );
    expect(hasButton(root, 'Forgot password?')).toBe(false);
    buttonByText(root, 'Create account now');

    const segments = Array.from(
      root.querySelectorAll('[role="group"] button'),
    ) as HTMLButtonElement[];
    expect(segments[0].getAttribute('aria-pressed')).toBe('false');
    expect(segments[1].getAttribute('aria-pressed')).toBe('true');

    segmentButton(root, 'Sign in').click();
    fixture.detectChanges();
    expect(root.querySelector('#welcome-name')).toBeNull();
    expect(hasButton(root, 'Forgot password?')).toBe(true);
  });

  it('validates required fields and email format before calling the service', () => {
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    submitForm(fixture);
    expect(alertText(fixture)).toBe('Email is required.');
    expect(auth.signIn).not.toHaveBeenCalled();

    setValue(fixture, '#welcome-email', 'not-an-email');
    submitForm(fixture);
    expect(alertText(fixture)).toBe('Enter a valid email.');
    expect(auth.signIn).not.toHaveBeenCalled();

    setValue(fixture, '#welcome-email', 'reader@example.com');
    submitForm(fixture);
    expect(alertText(fixture)).toBe('Password is required.');
    expect(auth.signIn).not.toHaveBeenCalled();

    segmentButton(root, 'Create account').click();
    fixture.detectChanges();
    setValue(fixture, '#welcome-email', 'reader@example.com');
    setValue(fixture, '#welcome-password', '12345');
    submitForm(fixture);
    expect(alertText(fixture)).toBe('Password is too weak.');
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('signs in with a trimmed email, shows pending state, and emits login success', async () => {
    const pending = deferred<AuthResult>();
    auth.signIn.mockReturnValue(pending.promise);
    auth.redirectError.set('linkedOtherProvider');
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    expect(alertText(fixture)).toBe('Email is linked to another sign-in method.');

    setValue(fixture, '#welcome-email', '  reader@example.com  ');
    setValue(fixture, '#welcome-password', 'secret123');
    submitForm(fixture);

    expect(auth.clearRedirectError).toHaveBeenCalledTimes(1);
    expect(alertText(fixture)).toBeNull();
    expect(buttonByText(root, 'Please wait…').disabled).toBe(true);
    expect((root.querySelector('#welcome-email') as HTMLInputElement).disabled).toBe(true);
    expect((root.querySelector('#welcome-password') as HTMLInputElement).disabled).toBe(true);
    expect(buttonByText(root, 'Continue with Google').disabled).toBe(true);
    expect(
      Array.from(root.querySelectorAll('[role="group"] button')).every(
        (button) => (button as HTMLButtonElement).disabled,
      ),
    ).toBe(true);

    pending.resolve({ ok: true });
    await flush(fixture);

    expect(auth.signIn).toHaveBeenCalledWith('reader@example.com', 'secret123');
    expect(emitted).toEqual([{ registered: false }]);
    expect(alertText(fixture)).toBeNull();
    expect(buttonByText(root, 'Sign in now').disabled).toBe(false);
  });

  it('registers with a trimmed display name and emits registration success', async () => {
    auth.register.mockResolvedValue({ ok: true });
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    segmentButton(root, 'Create account').click();
    fixture.detectChanges();
    setValue(fixture, '#welcome-name', '  Nele  ');
    setValue(fixture, '#welcome-email', ' nele@example.com ');
    setValue(fixture, '#welcome-password', 'secret123');
    submitForm(fixture);
    await flush(fixture);

    expect(auth.register).toHaveBeenCalledWith('nele@example.com', 'secret123', 'Nele');
    expect(emitted).toEqual([{ registered: true }]);
  });

  it('registers without a display name when it is left blank', async () => {
    auth.register.mockResolvedValue({ ok: true });
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    segmentButton(root, 'Create account').click();
    fixture.detectChanges();
    setValue(fixture, '#welcome-name', '   ');
    setValue(fixture, '#welcome-email', 'nele@example.com');
    setValue(fixture, '#welcome-password', 'secret123');
    submitForm(fixture);
    await flush(fixture);

    expect(auth.register).toHaveBeenCalledWith('nele@example.com', 'secret123', undefined);
    expect(emitted).toEqual([{ registered: true }]);
  });

  it('shows service failures without emitting success', async () => {
    auth.signIn.mockResolvedValue({ ok: false, error: 'invalidCredentials' });
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    setValue(fixture, '#welcome-email', 'reader@example.com');
    setValue(fixture, '#welcome-password', 'wrong-password');
    submitForm(fixture);
    await flush(fixture);

    expect(alertText(fixture)).toBe('Email or password is wrong.');
    expect(emitted).toEqual([]);

    segmentButton(root, 'Create account').click();
    fixture.detectChanges();
    auth.register.mockResolvedValue({ ok: false, error: 'emailAlreadyInUse' });
    setValue(fixture, '#welcome-email', 'nele@example.com');
    setValue(fixture, '#welcome-password', 'secret123');
    submitForm(fixture);
    await flush(fixture);

    expect(alertText(fixture)).toBe('Email already in use.');
    expect(emitted).toEqual([]);
  });

  it('clears a redirect error when the reader starts a different action', () => {
    auth.redirectError.set('linkedOtherProvider');
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    expect(alertText(fixture)).toBe('Email is linked to another sign-in method.');

    segmentButton(root, 'Create account').click();
    fixture.detectChanges();

    expect(auth.clearRedirectError).toHaveBeenCalledTimes(1);
    expect(alertText(fixture)).toBeNull();
  });

  it('disables the form while Google sign-in is pending and reports Google failures', async () => {
    const pending = deferred<AuthResult>();
    auth.signInWithGoogle.mockReturnValue(pending.promise);
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    buttonByText(root, 'Continue with Google').click();
    fixture.detectChanges();

    const pendingButton = buttonByText(root, 'Redirecting to Google…');
    expect(pendingButton.disabled).toBe(true);
    expect(pendingButton.querySelector('svg')).toBeNull();
    expect((root.querySelector('#welcome-email') as HTMLInputElement).disabled).toBe(true);
    expect(buttonByText(root, 'Sign in now').disabled).toBe(true);

    pending.resolve({ ok: true });
    await flush(fixture);
    expect(buttonByText(root, 'Continue with Google').disabled).toBe(false);
    expect(emitted).toEqual([]);

    auth.signInWithGoogle.mockResolvedValue({ ok: false, error: 'popupClosed' });
    buttonByText(root, 'Continue with Google').click();
    await flush(fixture);
    expect(alertText(fixture)).toBe('The sign-in window was closed. Please try again.');
  });

  it('toggles password visibility with accessible labels', () => {
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    let toggle = root.querySelector('button[aria-label="Show password"]') as HTMLButtonElement;
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect((root.querySelector('#welcome-password') as HTMLInputElement).type).toBe('password');

    toggle.click();
    fixture.detectChanges();

    toggle = root.querySelector('button[aria-label="Hide password"]') as HTMLButtonElement;
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect((root.querySelector('#welcome-password') as HTMLInputElement).type).toBe('text');

    toggle.click();
    fixture.detectChanges();
    expect(root.querySelector('button[aria-label="Show password"]')).toBeTruthy();
    expect((root.querySelector('#welcome-password') as HTMLInputElement).type).toBe('password');
  });

  it('opens the reset flow, validates the email, and returns to login', () => {
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    setValue(fixture, '#welcome-email', 'reader@example.com');
    buttonByText(root, 'Forgot password?').click();
    fixture.detectChanges();

    expect(root.textContent).toContain('Reset password');
    expect(root.querySelector('[role="group"]')).toBeNull();
    expect(hasButton(root, 'Continue with Google')).toBe(false);
    const resetEmail = root.querySelector('#welcome-reset-email') as HTMLInputElement;
    expect(resetEmail.value).toBe('reader@example.com');

    setValue(fixture, '#welcome-reset-email', '');
    submitForm(fixture);
    expect(alertText(fixture)).toBe('Email is required.');

    setValue(fixture, '#welcome-reset-email', 'bad');
    submitForm(fixture);
    expect(alertText(fixture)).toBe('Enter a valid email.');
    expect(auth.resetPassword).not.toHaveBeenCalled();

    buttonByText(root, 'Back to sign in').click();
    fixture.detectChanges();
    expect(root.querySelector('#welcome-email')).toBeTruthy();
    expect(root.querySelector('#welcome-password')).toBeTruthy();
    expect(root.querySelector('[role="group"]')).toBeTruthy();
  });

  it('sends a trimmed reset email with pending state and shows confirmation', async () => {
    const pending = deferred<AuthResult>();
    auth.resetPassword.mockReturnValue(pending.promise);
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    buttonByText(root, 'Forgot password?').click();
    fixture.detectChanges();
    setValue(fixture, '#welcome-reset-email', ' reader@example.com ');
    submitForm(fixture);

    expect(buttonByText(root, 'Sending…').disabled).toBe(true);
    expect((root.querySelector('#welcome-reset-email') as HTMLInputElement).disabled).toBe(true);

    pending.resolve({ ok: true });
    await flush(fixture);

    expect(auth.resetPassword).toHaveBeenCalledWith('reader@example.com');
    const status = root.querySelector('[role="status"]') as HTMLElement;
    expect(status.textContent).toContain('Check your inbox');
    expect(status.textContent).toContain('reader@example.com');
    expect(root.querySelector('#welcome-reset-email')).toBeNull();
    expect(alertText(fixture)).toBeNull();

    buttonByText(root, 'Back to sign in').click();
    fixture.detectChanges();
    expect(root.querySelector('#welcome-email')).toBeTruthy();
  });

  it('shows reset request failures', async () => {
    auth.resetPassword.mockResolvedValue({ ok: false, error: 'tooManyRequests' });
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    buttonByText(root, 'Forgot password?').click();
    fixture.detectChanges();
    setValue(fixture, '#welcome-reset-email', 'reader@example.com');
    submitForm(fixture);
    await flush(fixture);

    expect(alertText(fixture)).toBe('Too many attempts. Please try again.');
    expect(root.querySelector('#welcome-reset-email')).toBeTruthy();
    expect(root.querySelector('[role="status"]')).toBeNull();
  });
});
