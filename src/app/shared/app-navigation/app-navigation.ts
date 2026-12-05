import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  selector: 'app-navigation',
  imports: [RouterLink, RouterLinkActive, TranslocoPipe],
  templateUrl: './app-navigation.html',
})
export class AppNavigation {}
