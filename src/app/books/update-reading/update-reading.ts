import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppNavigation } from '../../shared/app-navigation/app-navigation';
import { SiteFooter } from '../../shared/site-footer/site-footer';
import { Book, validatePageValues, withReadingDetails } from '../book';
import { BookStore } from '../book-store';
import { BookForm, BookFormValue } from '../book-form/book-form';

@Component({
  selector: 'app-update-reading',
  imports: [AppNavigation, BookForm, RouterLink, SiteFooter, TranslocoPipe],
  templateUrl: './update-reading.html',
})
export class UpdateReading {
  private readonly router = inject(Router);
  protected readonly store = inject(BookStore);

  readonly id = input.required<string>();
  readonly formMode = input<'reading' | 'edit'>('reading');
  protected readonly book = signal<Book | undefined>(undefined);
  protected readonly notFound = signal(false);
  protected readonly saveError = signal<string | undefined>(undefined);
  protected readonly saving = signal(false);
  protected readonly initialValue = computed<BookFormValue>(() => {
    const book = this.book();
    return book
      ? {
          title: book.title,
          ...(book.author === undefined ? {} : { author: book.author }),
          ...(book.isbn === undefined ? {} : { isbn: book.isbn }),
          ...(book.coverUrl === undefined ? {} : { coverUrl: book.coverUrl }),
          ...(book.coverImage === undefined ? {} : { coverImage: book.coverImage }),
          status: book.status,
          ...(book.currentPage === undefined ? {} : { currentPage: book.currentPage }),
          ...(book.totalPages === undefined ? {} : { totalPages: book.totalPages }),
        }
      : { title: '', status: 'want-to-read' };
  });

  constructor() {
    effect(() => {
      const id = this.id();
      if (this.store.loadError() || !this.store.hasValue()) {
        return;
      }

      const book = this.store.books().find((entry) => entry.id === id);
      if (!book) {
        this.book.set(undefined);
        this.notFound.set(true);
        return;
      }
      if (this.book()?.id === id) {
        return;
      }
      this.notFound.set(false);
      this.saveError.set(undefined);
      this.book.set(book);
    });
  }

  protected retryLoad(): void {
    this.store.retry();
  }

  protected async save(value: BookFormValue): Promise<void> {
    const existing = this.book();
    if (!existing) {
      return;
    }

    this.saveError.set(undefined);
    this.saving.set(true);
    let updated = existing;
    if (this.formMode() === 'edit') {
      updated = {
        ...existing,
        title: value.title,
        author: value.author,
        isbn: value.isbn,
        coverUrl: value.coverUrl,
      };
      if (value.coverImage === null) {
        delete updated.coverImage;
        delete updated.hasCover;
        delete updated.coverUpdatedAt;
      } else if (value.coverImage) {
        updated.coverImage = value.coverImage;
      }
    }
    const book = withReadingDetails(updated, {
      status: value.status,
      ...(value.totalPages === undefined ? {} : { totalPages: value.totalPages }),
      ...(value.currentPage === undefined ? {} : { currentPage: value.currentPage }),
    });

    try {
      if (await this.store.save(book)) {
        await this.router.navigate(['/library']);
      } else {
        this.saveError.set('books.errors.save');
      }
    } finally {
      this.saving.set(false);
    }
  }

  protected async cancel(): Promise<void> {
    await this.router.navigate(['/library']);
  }
}
