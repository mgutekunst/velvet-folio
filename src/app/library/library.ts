import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AuthService } from '../auth/auth.service';
import { Book, BookStatus } from '../books/book';
import { BookCover } from '../books/book-cover/book-cover';
import { BookStore } from '../books/book-store';
import { LocalLibraryOffer } from '../books/local-library-offer/local-library-offer';
import { SyncBanner } from '../books/sync-banner/sync-banner';
import { AppNavigation } from '../shared/app-navigation/app-navigation';
import { SiteFooter } from '../shared/site-footer/site-footer';

type LibraryFilter = 'all' | BookStatus;

type DeleteDialogState =
  | { kind: 'closed' }
  | { kind: 'confirming'; book: Book }
  | { kind: 'deleting'; book: Book }
  | { kind: 'failed'; book: Book };

@Component({
  selector: 'app-library',
  imports: [
    AppNavigation,
    BookCover,
    LocalLibraryOffer,
    RouterLink,
    SiteFooter,
    SyncBanner,
    TranslocoPipe,
  ],
  templateUrl: './library.html',
})
export class Library {
  protected readonly auth = inject(AuthService);
  protected readonly store = inject(BookStore);
  protected readonly filter = signal<LibraryFilter>('all');
  protected readonly deleteState = signal<DeleteDialogState>({ kind: 'closed' });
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

  protected openDeleteDialog(book: Book, dialog: HTMLDialogElement): void {
    this.deleteState.set({ kind: 'confirming', book });
    dialog.showModal();
  }

  protected async confirmDelete(dialog: HTMLDialogElement): Promise<void> {
    const state = this.deleteState();
    if (state.kind !== 'confirming' && state.kind !== 'failed') {
      return;
    }

    this.deleteState.set({ kind: 'deleting', book: state.book });
    if (await this.store.remove(state.book)) {
      this.deleteState.set({ kind: 'closed' });
      dialog.close();
      return;
    }

    this.deleteState.set({ kind: 'failed', book: state.book });
  }

  protected closeDeleteDialog(): void {
    if (this.deleteState().kind !== 'deleting') {
      this.deleteState.set({ kind: 'closed' });
    }
  }

  protected preventDeleteDialogCancel(event: Event): void {
    if (this.deleteState().kind === 'deleting') {
      event.preventDefault();
    }
  }
}
