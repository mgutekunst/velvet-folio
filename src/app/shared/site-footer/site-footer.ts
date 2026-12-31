import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  selector: 'app-site-footer',
  imports: [RouterLink, TranslocoPipe],
  templateUrl: './site-footer.html',
})
export class SiteFooter {}
