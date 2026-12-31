import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { GuestChoice } from './guest-choice';
import { safeReturnUrl } from './return-url';

export const sessionGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const guestChoice = inject(GuestChoice);
  const router = inject(Router);
  await auth.whenReady();
  if (auth.isSignedIn() || guestChoice.isGuest()) {
    return true;
  }
  const queryParams = state.url === '/' ? undefined : { returnUrl: state.url };
  return router.createUrlTree(['/welcome'], queryParams ? { queryParams } : {});
};

export const welcomeGuard: CanActivateFn = async (route) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.whenReady();
  if (!auth.isSignedIn()) {
    return true;
  }
  const returnUrl = safeReturnUrl(route.queryParamMap.get('returnUrl'), '/account');
  return router.parseUrl(returnUrl);
};

export const accountGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.whenReady();
  if (auth.isSignedIn()) {
    return true;
  }
  return router.createUrlTree(['/welcome'], { queryParams: { returnUrl: '/account' } });
};
