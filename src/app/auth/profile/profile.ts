import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppNavigation } from '../../shared/app-navigation/app-navigation';
import { SiteFooter } from '../../shared/site-footer/site-footer';
import { AccountCard } from '../account-card/account-card';
import { AuthService } from '../auth.service';
import { GuestChoice } from '../guest-choice';
import { safeReturnUrl } from '../return-url';
import { WelcomeCard } from '../welcome-card/welcome-card';

@Component({
  selector: 'app-profile',
  imports: [AccountCard, AppNavigation, SiteFooter, TranslocoPipe, WelcomeCard],
  templateUrl: './profile.html',
})
export class Profile {
  protected readonly auth = inject(AuthService);
  private readonly guestChoice = inject(GuestChoice);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  protected async onAuthenticated(event: { registered: boolean }): Promise<void> {
    if (event.registered) {
      await this.router.navigateByUrl('/account');
      return;
    }
    const returnUrl = safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl'), '/');
    await this.router.navigateByUrl(returnUrl);
  }

  protected async continueAsGuest(): Promise<void> {
    this.guestChoice.choose();
    const returnUrl = safeReturnUrl(this.route.snapshot.queryParamMap.get('returnUrl'), '/');
    const target = returnUrl.split(/[?#]/, 1)[0] === '/account' ? '/' : returnUrl;
    await this.router.navigateByUrl(target);
  }
}
