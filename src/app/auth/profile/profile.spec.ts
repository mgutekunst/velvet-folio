import { Component, WritableSignal, input, output, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountCard } from '../account-card/account-card';
import { AuthUser } from '../auth-user';
import { AuthService } from '../auth.service';
import { GuestChoice } from '../guest-choice';
import { WelcomeCard } from '../welcome-card/welcome-card';
import { AppNavigation } from '../../shared/app-navigation/app-navigation';
import { Profile } from './profile';

const translation = {
  navigation: {
    profileLabel: 'Profile / Sign in',
  },
  auth: {
    profile: {
      quote: 'A quiet corner for your books',
      headline: 'Welcome to your reading world',
      subtitle: 'Track your books, covers, and reading progress.',
    },
    advantages: {
      title: 'Your benefits with Velvet Folio',
      offline: {
        title: 'PWA & works offline',
        description: 'Manage your books, covers, and reading progress without a connection.',
      },
      sync: {
        title: 'Automatic cloud synchronization',
        description: 'Sign in to keep books, covers, and reading progress in sync.',
      },
      private: {
        title: 'Your private reading sanctuary',
        description: 'No ads, no pressure. Shape your digital shelves calmly.',
      },
    },
    guest: {
      cta: 'Continue as guest',
      notice:
        'Your books stay only in this browser on this device. Clearing your browser data will erase them. If you sign in later, you can move them into an account.',
    },
  },
};

@Component({
  selector: 'app-navigation',
  template:
    '<div data-testid="nav" [attr.data-label]="labelKey()" [attr.data-add]="showAddBook()"></div>',
})
class NavStub {
  readonly labelKey = input('navigation.brandline');
  readonly showAddBook = input(true);
}

@Component({
  selector: 'app-welcome-card',
  template: `
    <button data-testid="emit-login" (click)="authenticated.emit({ registered: false })">
      simulate login
    </button>
    <button data-testid="emit-register" (click)="authenticated.emit({ registered: true })">
      simulate registration
    </button>
  `,
})
class WelcomeStub {
  readonly authenticated = output<{ registered: boolean }>();
}

@Component({
  selector: 'app-account-card',
  template: '<div data-testid="account-card"></div>',
})
class AccountStub {}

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

async function flush(fixture: ComponentFixture<Profile>): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  fixture.detectChanges();
}

describe('Profile', () => {
  let auth: {
    isSignedIn: WritableSignal<boolean>;
    user: WritableSignal<AuthUser | null | undefined>;
  };
  let guestChoice: { choose: ReturnType<typeof vi.fn> };
  let router: { navigateByUrl: ReturnType<typeof vi.fn> };
  let queryParams: Record<string, string>;

  beforeEach(async () => {
    auth = {
      isSignedIn: signal(false),
      user: signal<AuthUser | null | undefined>(null),
    };
    guestChoice = { choose: vi.fn() };
    router = { navigateByUrl: vi.fn().mockResolvedValue(true) };
    queryParams = {};
    const activatedRoute = {
      get snapshot() {
        return { queryParamMap: convertToParamMap(queryParams) };
      },
    };

    await TestBed.configureTestingModule({
      imports: [
        Profile,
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
        { provide: GuestChoice, useValue: guestChoice },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: activatedRoute },
      ],
    })
      .overrideComponent(Profile, {
        remove: { imports: [AppNavigation, WelcomeCard, AccountCard] },
        add: { imports: [NavStub, WelcomeStub, AccountStub] },
      })
      .compileComponents();
  });

  function create(): ComponentFixture<Profile> {
    const fixture = TestBed.createComponent(Profile);
    fixture.detectChanges();
    return fixture;
  }

  async function clickAndFlush(fixture: ComponentFixture<Profile>, selector: string) {
    (fixture.nativeElement.querySelector(selector) as HTMLButtonElement).click();
    await flush(fixture);
  }

  it('renders the signed-out welcome shell with benefits and a guest option', () => {
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;
    const nav = root.querySelector('[data-testid="nav"]') as HTMLElement;

    expect(nav.dataset['label']).toBe('navigation.profileLabel');
    expect(nav.dataset['add']).toBe('false');
    expect(root.querySelector('main#main-content')).toBeTruthy();
    expect(root.querySelector('h1')?.textContent?.trim()).toBe(
      'Welcome to your reading world',
    );
    expect(root.textContent).toContain('A quiet corner for your books');
    expect(root.textContent).toContain('Track your books, covers, and reading progress.');
    expect(root.textContent).toContain('Your benefits with Velvet Folio');

    const advantages = Array.from(root.querySelectorAll('article'));
    expect(advantages).toHaveLength(3);
    expect(advantages[0].textContent).toContain('PWA & works offline');
    expect(advantages[0].textContent).toContain('reading progress');
    expect(advantages[1].textContent).toContain('Automatic cloud synchronization');
    expect(advantages[2].textContent).toContain('Your private reading sanctuary');
    expect(root.textContent?.toLowerCase()).not.toContain('notes');
    expect(root.textContent?.toLowerCase()).not.toContain('quotes');

    expect(root.querySelector('app-welcome-card')).toBeTruthy();
    expect(root.querySelector('app-account-card')).toBeNull();
    expect(root.querySelector('[data-testid="emit-login"]')).toBeTruthy();

    const guestButton = buttonByText(root, 'Continue as guest');
    expect(guestButton).toBeTruthy();
    expect(root.textContent).toContain(
      'Your books stay only in this browser on this device.',
    );
    expect(root.textContent).toContain('Clearing your browser data will erase them.');
    expect(root.textContent).toContain('If you sign in later, you can move them into an account.');
  });

  it('shows the account card and hides the guest option when signed in', () => {
    auth.isSignedIn.set(true);
    auth.user.set({
      uid: 'reader-1',
      email: 'reader@example.com',
      emailVerified: true,
      displayName: 'Nele',
      photoURL: null,
      providerIds: ['password'],
    });

    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('app-account-card')).toBeTruthy();
    expect(root.querySelector('[data-testid="account-card"]')).toBeTruthy();
    expect(root.querySelector('app-welcome-card')).toBeNull();
    expect(hasButton(root, 'Continue as guest')).toBe(false);
    expect(root.textContent).not.toContain('only in this browser');
    expect(root.querySelectorAll('article')).toHaveLength(3);
  });

  it('remembers guest mode and returns to the requested safe page', async () => {
    queryParams = { returnUrl: '/library?filter=read' };
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    buttonByText(root, 'Continue as guest').click();
    await flush(fixture);

    expect(guestChoice.choose).toHaveBeenCalledTimes(1);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/library?filter=read');
  });

  it.each([
    [{}, '/'],
    [{ returnUrl: 'https://evil.example/library' }, '/'],
    [{ returnUrl: '//evil.example/library' }, '/'],
    [{ returnUrl: '/welcome' }, '/'],
    [{ returnUrl: '/account' }, '/'],
    [{ returnUrl: '/account?tab=security' }, '/'],
  ])('falls back to home for an unsafe guest return target (%j)', async (query, expected) => {
    queryParams = query;
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    buttonByText(root, 'Continue as guest').click();
    await flush(fixture);

    expect(guestChoice.choose).toHaveBeenCalledTimes(1);
    expect(router.navigateByUrl).toHaveBeenCalledWith(expected);
  });

  it('sends registered readers to the account page', async () => {
    queryParams = { returnUrl: '/library' };
    const fixture = create();

    await clickAndFlush(fixture, '[data-testid="emit-register"]');

    expect(router.navigateByUrl).toHaveBeenCalledWith('/account');
  });

  it('returns signed-in readers to the safe requested page after login', async () => {
    queryParams = { returnUrl: '/library?filter=read' };
    const fixture = create();

    await clickAndFlush(fixture, '[data-testid="emit-login"]');

    expect(router.navigateByUrl).toHaveBeenCalledWith('/library?filter=read');
  });

  it('falls back to home after login without a safe return target', async () => {
    queryParams = { returnUrl: 'https://evil.example' };
    const fixture = create();

    await clickAndFlush(fixture, '[data-testid="emit-login"]');

    expect(router.navigateByUrl).toHaveBeenCalledWith('/');
  });
});
