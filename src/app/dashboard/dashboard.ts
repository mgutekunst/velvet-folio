import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../auth/auth.service';
import { Book, getProgress } from '../books/book';
import { BookPreview } from '../books/book-preview/book-preview';
import { BookStore } from '../books/book-store';
import { LocalLibraryOffer } from '../books/local-library-offer/local-library-offer';
import { SyncBanner } from '../books/sync-banner/sync-banner';
import { AppNavigation } from '../shared/app-navigation/app-navigation';
import { SiteFooter } from '../shared/site-footer/site-footer';

@Component({
  selector: 'app-dashboard',
  imports: [
    AppNavigation,
    BookPreview,
    LocalLibraryOffer,
    RouterLink,
    SiteFooter,
    SyncBanner,
    TranslocoPipe,
  ],
  templateUrl: './dashboard.html',
})
export class Dashboard {
  protected readonly auth = inject(AuthService);
  protected readonly store = inject(BookStore);
  protected readonly books = this.store.books;
  protected readonly currentlyReading = computed(() =>
    this.books()
      .filter((book) => book.status === 'currently-reading')
      .sort((left, right) => right.createdAt - left.createdAt),
  );
  protected readonly wantToRead = computed(() =>
    this.books()
      .filter((book) => book.status === 'want-to-read')
      .sort((left, right) => right.createdAt - left.createdAt),
  );
  protected readonly recentlyRead = computed(() =>
    this.books()
      .filter((book) => book.status === 'read')
      .sort((left, right) => (right.completedAt ?? 0) - (left.completedAt ?? 0)),
  );
  protected readonly counts = computed(() => ({
    'currently-reading': this.currentlyReading().length,
    read: this.recentlyRead().length,
    'want-to-read': this.wantToRead().length,
  }));
  protected readonly hasBooks = computed(() => this.books().length > 0);

  protected progress(book: Book): number | undefined {
    return getProgress(book);
  }

  protected missingProgressKey(book: Book): string | undefined {
    if (book.status !== 'currently-reading') {
      return undefined;
    }
    if (book.totalPages === undefined) {
      return 'books.progressHint.missingTotal';
    }
    if (book.currentPage === undefined) {
      return 'books.progressHint.missingCurrent';
    }
    return undefined;
  }
}
