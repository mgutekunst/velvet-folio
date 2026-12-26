import { WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { beforeEach, describe, expect, it } from 'vitest';
import { AuthUser } from '../../auth/auth-user';
import { AuthService } from '../../auth/auth.service';
import { AppNavigation } from './app-navigation';

const translations = {
  navigation: {
    skipLink: 'Skip to content',
    homeLabel: 'Home',
    brandline: 'Reading corner',
    addBook: 'Add book',
    label: 'Navigation',
    home: 'Home',
    library: 'Library',
    add: 'Add',
    profile: 'Profile',
    profileLabel: 'Profile / Sign in',
  },
};

interface MockAuth {
  readonly user: WritableSignal<AuthUser | null | undefined>;
  readonly isSignedIn: WritableSignal<boolean>;
}

describe('AppNavigation', () => {
  let auth: MockAuth;

  beforeEach(async () => {
    auth = {
      user: signal<AuthUser | null | undefined>(null),
      isSignedIn: signal(false),
    };

    await TestBed.configureTestingModule({
      imports: [
        AppNavigation,
        TranslocoTestingModule.forRoot({
          langs: { en: translations },
          translocoConfig: {
            availableLangs: ['en'],
            defaultLang: 'en',
          },
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: auth },
      ],
    }).compileComponents();
  });

  function render() {
    const fixture = TestBed.createComponent(AppNavigation);
    fixture.detectChanges();
    return fixture;
  }

  it('renders the brand header, add-book pill, signed-out avatar, and four-tab bottom nav', () => {
    const compiled = render().nativeElement as HTMLElement;
    const header = compiled.querySelector('header')!;
    const nav = compiled.querySelector('nav')!;

    expect(compiled.querySelector('a[href="#main-content"]')?.textContent?.trim()).toBe(
      'Skip to content',
    );

    const brandLink = header.querySelector('a[aria-label="Home"]')!;
    expect(brandLink.getAttribute('href')).toBe('/');
    expect(brandLink.querySelector('img')?.getAttribute('src')).toBe(
      '/images/brand/velvet-folio-logo.jpg',
    );
    expect(brandLink.textContent).toContain('Velvet Folio');
    expect(brandLink.textContent).toContain('Reading corner');

    const addBookLink = header.querySelector('a[href="/books/new"]');
    expect(addBookLink).toBeTruthy();
    expect(addBookLink?.textContent).toContain('Add book');

    const avatar = header.querySelector('a[aria-label="Profile / Sign in"]')!;
    expect(avatar.getAttribute('href')).toBe('/welcome');
    expect(avatar.querySelector('img')?.getAttribute('src')).toBe(
      '/images/brand/reader-profile.jpg',
    );

    expect(nav.getAttribute('aria-label')).toBe('Navigation');
    const tabs = Array.from(nav.querySelectorAll('a'));
    expect(tabs.map((tab) => tab.getAttribute('href'))).toEqual([
      '/',
      '/library',
      '/books/new',
      '/account',
    ]);
    expect(tabs[3].textContent).toContain('account_circle');
    expect(tabs[3].textContent).toContain('Profile');
  });

  it('translates the label input and hides the add-book action when requested', () => {
    const fixture = TestBed.createComponent(AppNavigation);
    fixture.componentRef.setInput('labelKey', 'navigation.profileLabel');
    fixture.componentRef.setInput('showAddBook', false);
    fixture.detectChanges();

    const header = (fixture.nativeElement as HTMLElement).querySelector('header')!;
    expect(header.querySelector('a[aria-label="Home"]')?.textContent).toContain(
      'Profile / Sign in',
    );
    expect(header.querySelector('a[href="/books/new"]')).toBeNull();
    expect(header.querySelector('a[aria-label="Profile / Sign in"]')?.getAttribute('href')).toBe(
      '/welcome',
    );
  });

  it('links the avatar to the account page and shows the user photo when signed in', () => {
    auth.isSignedIn.set(true);
    auth.user.set({
      uid: 'reader-1',
      email: 'reader@example.com',
      emailVerified: true,
      displayName: 'Nele',
      photoURL: 'https://example.com/nele.jpg',
      providerIds: ['google.com'],
    });

    const header = (render().nativeElement as HTMLElement).querySelector('header')!;
    const avatar = header.querySelector('a[aria-label="Profile / Sign in"]')!;

    expect(avatar).toBeTruthy();
    expect(avatar.getAttribute('href')).toBe('/account');
    expect(avatar.querySelector('img')?.getAttribute('src')).toBe(
      'https://example.com/nele.jpg',
    );
    expect(avatar.getAttribute('aria-label')).toBe('Profile / Sign in');
  });

  it('falls back to the bundled portrait when a signed-in user has no photo', () => {
    auth.isSignedIn.set(true);
    auth.user.set({
      uid: 'reader-1',
      email: 'reader@example.com',
      emailVerified: true,
      displayName: 'Nele',
      photoURL: null,
      providerIds: ['password'],
    });

    const header = (render().nativeElement as HTMLElement).querySelector('header')!;
    const avatar = header.querySelector('a[aria-label="Profile / Sign in"]')!;
    expect(avatar.getAttribute('href')).toBe('/account');
    expect(avatar.querySelector('img')?.getAttribute('src')).toBe(
      '/images/brand/reader-profile.jpg',
    );
  });
});
