import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppNavigation } from '../../shared/app-navigation/app-navigation';
import { SiteFooter } from '../../shared/site-footer/site-footer';
import { LEGAL_OPERATOR } from '../legal-info';

@Component({
  selector: 'app-privacy-notice',
  imports: [AppNavigation, RouterLink, SiteFooter, TranslocoPipe],
  templateUrl: './privacy-notice.html',
})
export class PrivacyNotice {
  protected readonly operator = LEGAL_OPERATOR;
}
