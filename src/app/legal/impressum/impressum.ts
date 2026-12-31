import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppNavigation } from '../../shared/app-navigation/app-navigation';
import { SiteFooter } from '../../shared/site-footer/site-footer';
import { LEGAL_OPERATOR } from '../legal-info';

@Component({
  selector: 'app-impressum',
  imports: [AppNavigation, RouterLink, SiteFooter, TranslocoPipe],
  templateUrl: './impressum.html',
})
export class Impressum {
  protected readonly operator = LEGAL_OPERATOR;
}
