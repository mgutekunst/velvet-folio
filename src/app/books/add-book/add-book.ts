import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { AppNavigation } from '../../shared/app-navigation/app-navigation';
import { SiteFooter } from '../../shared/site-footer/site-footer';
import { Book, withReadingDetails } from '../book';
import { BookStore } from '../book-store';
import { BookForm, BookFormValue } from '../book-form/book-form';

@Component({
  selector: 'app-add-book',
  imports: [AppNavigation, BookForm, SiteFooter, TranslocoPipe],
  templateUrl: './add-book.html',
})
export class AddBook {
  private readonly router = inject(Router);
  protected readonly store = inject(BookStore);

  protected readonly initialValue: BookFormValue = { title: '', status: 'want-to-read' };
  protected readonly saveError = signal<string | undefined>(undefined);
  protected readonly saving = signal(false);

  protected async save(value: BookFormValue): Promise<void> {
    this.saveError.set(undefined);
    this.saving.set(true);
    const now = Date.now();
    const newBook: Book = {
      id: globalThis.crypto.randomUUID(),
      title: value.title,
      status: 'want-to-read',
      createdAt: now,
      ...(value.author ? { author: value.author } : {}),
      ...(value.isbn ? { isbn: value.isbn } : {}),
      ...(value.coverUrl ? { coverUrl: value.coverUrl } : {}),
      ...(value.coverImage ? { coverImage: value.coverImage } : {}),
      ...(value.totalPages === undefined ? {} : { totalPages: value.totalPages }),
      ...(value.currentPage === undefined ? {} : { currentPage: value.currentPage }),
    };
    const book = withReadingDetails(
      newBook,
      {
        status: value.status,
        ...(value.totalPages === undefined ? {} : { totalPages: value.totalPages }),
        ...(value.currentPage === undefined ? {} : { currentPage: value.currentPage }),
      },
      now,
    );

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
