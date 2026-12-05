import { Component, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  selector: 'app-dashboard',
  imports: [TranslocoPipe],
  templateUrl: './dashboard.html',
})
export class Dashboard {
  protected readonly isFavorite = signal(true);
  protected readonly isSaved = signal(true);

  protected toggleFavorite(): void {
    this.isFavorite.update((favorite) => !favorite);
  }

  protected toggleSaved(): void {
    this.isSaved.update((saved) => !saved);
  }
}
