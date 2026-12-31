import { Component, inject, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../../auth/auth.service';

@Component({
  selector: 'app-navigation',
  imports: [RouterLink, RouterLinkActive, TranslocoPipe],
  templateUrl: './app-navigation.html',
})
export class AppNavigation {
  protected readonly auth = inject(AuthService);
  readonly labelKey = input('navigation.brandline');
  readonly showAddBook = input(true);
}
