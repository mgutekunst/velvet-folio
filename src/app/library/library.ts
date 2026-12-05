import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { BookStatus } from '../books/book';
import { BookCover } from '../books/book-cover/book-cover';
import { BookStore } from '../books/book-store';
import { AppNavigation } from '../shared/app-navigation/app-navigation';

type LibraryFilter = 'all' | BookStatus;

@Component({
  selector: 'app-library',
  imports: [AppNavigation, BookCover, RouterLink, TranslocoPipe],
  templateUrl: './library.html',
})
export class Library {
  protected readonly store = inject(BookStore);
  protected readonly filter = signal<LibraryFilter>('all');
  protected readonly filters: LibraryFilter[] = [
    'all',
    'want-to-read',
    'currently-reading',
    'read',
  ];
  protected readonly filteredBooks = computed(() => {
    const filter = this.filter();
    return this.store
      .books()
      .filter((book) => filter === 'all' || book.status === filter)
      .sort((left, right) => right.createdAt - left.createdAt);
  });

  protected statusKey(status: LibraryFilter): string {
    return status === 'all' ? 'library.filters.all' : `books.status.${status}`;
  }
}
