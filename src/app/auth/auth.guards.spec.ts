import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
  convertToParamMap,
  provideRouter,
} from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { routes } from '../app.routes';
import { accountGuard, sessionGuard, welcomeGuard } from './auth.guards';
import { AuthService } from './auth.service';
import { GuestChoice } from './guest-choice';
import { Profile } from './profile/profile';

describe('auth guards', () => {
  let signedIn: boolean;
  let guest: boolean;
  let ready: Promise<void>;
  let whenReady: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    signedIn = false;
    guest = false;
    ready = Promise.resolve();
    whenReady = vi.fn(() => ready);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            whenReady,
            isSignedIn: () => signedIn,
          },
        },
        {
          provide: GuestChoice,
          useValue: { isGuest: () => guest },
        },
      ],
    });
  });

  function routeState(url = '/'): RouterStateSnapshot {
    return { url } as RouterStateSnapshot;
  }

  function route(query: Record<string, string> = {}): ActivatedRouteSnapshot {
    return { queryParamMap: convertToParamMap(query) } as ActivatedRouteSnapshot;
  }

  function serialize(result: unknown): string {
    expect(result).toBeInstanceOf(UrlTree);
    return TestBed.inject(Router).serializeUrl(result as UrlTree);
  }

  describe('sessionGuard', () => {
    it('lets a signed-in reader through after auth is ready', async () => {
      signedIn = true;

      const result = await TestBed.runInInjectionContext(() =>
        sessionGuard(route(), routeState('/library')),
      );

      expect(result).toBe(true);
      expect(whenReady).toHaveBeenCalledTimes(1);
    });

    it('lets a remembered guest through', async () => {
      guest = true;

      const result = await TestBed.runInInjectionContext(() =>
        sessionGuard(route(), routeState('/library')),
      );

      expect(result).toBe(true);
      expect(whenReady).toHaveBeenCalledTimes(1);
    });

    it('sends signed-out visitors to welcome without a returnUrl for home', async () => {
      const result = await TestBed.runInInjectionContext(() =>
        sessionGuard(route(), routeState('/')),
      );

      expect(serialize(result)).toBe('/welcome');
    });

    it('sends signed-out visitors to welcome with the requested page as returnUrl', async () => {
      const result = await TestBed.runInInjectionContext(() =>
        sessionGuard(route(), routeState('/library?filter=read')),
      );

      expect(serialize(result)).toBe('/welcome?returnUrl=%2Flibrary%3Ffilter%3Dread');
    });

    it('waits for auth readiness before deciding', async () => {
      let resolveReady!: () => void;
      ready = new Promise<void>((resolve) => {
        resolveReady = resolve;
      });
      let settled = false;

      const pending = TestBed.runInInjectionContext(() =>
        sessionGuard(route(), routeState('/library')),
      );
      void Promise.resolve(pending).then(() => {
        settled = true;
      });
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(settled).toBe(false);
      resolveReady();
      expect(serialize(await pending)).toBe('/welcome?returnUrl=%2Flibrary');
    });
  });

  describe('welcomeGuard', () => {
    it('allows signed-out visitors', async () => {
      const result = await TestBed.runInInjectionContext(() =>
        welcomeGuard(route(), routeState('/welcome')),
      );

      expect(result).toBe(true);
    });

    it('sends signed-in readers to the safe returnUrl', async () => {
      signedIn = true;

      const result = await TestBed.runInInjectionContext(() =>
        welcomeGuard(route({ returnUrl: '/library?filter=read' }), routeState('/welcome')),
      );

      expect(serialize(result)).toBe('/library?filter=read');
    });

    const queriesWithoutSafeReturnUrl: Array<Record<string, string>> = [
      {},
      { returnUrl: 'https://evil.example' },
      { returnUrl: '//evil.example' },
      { returnUrl: '/welcome' },
    ];
    it.each(queriesWithoutSafeReturnUrl)(
      'sends signed-in readers without a safe returnUrl to the account page (%j)',
      async (query) => {
        signedIn = true;

        const result = await TestBed.runInInjectionContext(() =>
          welcomeGuard(route(query), routeState('/welcome')),
        );

        expect(serialize(result)).toBe('/account');
      },
    );
  });

  describe('accountGuard', () => {
    it('allows signed-in readers', async () => {
      signedIn = true;

      const result = await TestBed.runInInjectionContext(() =>
        accountGuard(route(), routeState('/account')),
      );

      expect(result).toBe(true);
    });

    it('sends signed-out visitors to welcome with account as returnUrl', async () => {
      const result = await TestBed.runInInjectionContext(() =>
        accountGuard(route(), routeState('/account')),
      );

      expect(serialize(result)).toBe('/welcome?returnUrl=%2Faccount');
    });
  });

  it('protects app routes and loads the shared profile page for welcome and account', async () => {
    const byPath = new Map(routes.map((entry) => [entry.path, entry]));

    for (const path of ['', 'library', 'books/new', 'books/:id/reading', 'books/:id/edit']) {
      expect(byPath.get(path)?.canActivate).toEqual([sessionGuard]);
    }

    const welcome = byPath.get('welcome');
    const account = byPath.get('account');
    expect(welcome?.canActivate).toEqual([welcomeGuard]);
    expect(account?.canActivate).toEqual([accountGuard]);
    expect(await welcome?.loadComponent?.()).toBe(Profile);
    expect(await account?.loadComponent?.()).toBe(Profile);
    expect(byPath.get('**')).toEqual({ path: '**', redirectTo: '' });
  });
});
