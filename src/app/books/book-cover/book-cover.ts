import { Component, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  selector: 'app-book-cover',
  imports: [TranslocoPipe],
  templateUrl: './book-cover.html',
})
export class BookCover {
  readonly url = input<string | undefined>();
  readonly title = input.required<string>();
  readonly failed = signal(false);
}
