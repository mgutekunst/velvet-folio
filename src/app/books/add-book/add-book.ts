import { DOCUMENT } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormField, form, maxLength, required, submit, validate } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AppNavigation } from '../../shared/app-navigation/app-navigation';
import {
  BOOK_STATUSES,
  Book,
  BookStatus,
  validateCoverUrl,
  validatePageValues,
  withReadingDetails,
} from '../book';
import { BookStore } from '../book-store';

interface AddBookFormModel {
  title: string;
  author: string;
  coverUrl: string;
  status: BookStatus;
  currentPage: string;
  totalPages: string;
}

@Component({
  selector: 'app-add-book',
  imports: [AppNavigation, FormField, RouterLink, TranslocoPipe],
  templateUrl: './add-book.html',
})
export class AddBook {
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  protected readonly store = inject(BookStore);

  protected readonly statuses = BOOK_STATUSES;
  private readonly model = signal<AddBookFormModel>({
    title: '',
    author: '',
    coverUrl: '',
    status: 'want-to-read',
    currentPage: '',
    totalPages: '',
  });
  protected readonly addBookForm = form(this.model, (path) => {
    required(path.title, { message: 'books.validation.emptyTitle' });
    validate(path.title, ({ value }) =>
      value().length > 0 && !value().trim()
        ? { kind: 'whitespace', message: 'books.validation.emptyTitle' }
        : undefined,
    );
    maxLength(path.title, 200, { message: 'books.validation.titleTooLong' });
    maxLength(path.author, 160, { message: 'books.validation.authorTooLong' });
    validate(path.currentPage, ({ value, valueOf }) => {
      const pages = validatePageValues(value(), valueOf(path.totalPages));
      return pages === 'current-exceeds-total'
        ? {
            kind: 'current-exceeds-total',
            message: 'books.validation.current-exceeds-total',
          }
        : undefined;
    });
  });
  protected readonly validationError = signal<string | undefined>(undefined);

  protected missingPageHint(): string | undefined {
    const model = this.model();
    if (model.status !== 'currently-reading') {
      return undefined;
    }
    if (!model.totalPages.trim()) {
      return 'books.progressHint.missingTotal';
    }
    if (!model.currentPage.trim()) {
      return 'books.progressHint.missingCurrent';
    }
    return undefined;
  }

  protected async save(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    this.validationError.set(undefined);
    await submit(this.addBookForm, async () => {
      const {
        title,
        author,
        coverUrl: coverUrlInput,
        status,
        currentPage,
        totalPages,
      } = this.model();
      if (!title.trim()) {
        this.validationError.set('books.validation.emptyTitle');
        return;
      }

      const pages = validatePageValues(currentPage, totalPages);
      if (typeof pages === 'string') {
        this.validationError.set(`books.validation.${pages}`);
        return;
      }

      const coverUrl = validateCoverUrl(coverUrlInput);
      if (coverUrl === null) {
        this.validationError.set('books.validation.coverUrl');
        return;
      }

      const now = Date.now();
      const newBook: Book = {
        id: globalThis.crypto.randomUUID(),
        title: title.trim(),
        status: 'want-to-read',
        createdAt: now,
        ...(author.trim() ? { author: author.trim() } : {}),
        ...(coverUrl ? { coverUrl } : {}),
        ...(pages.totalPages === undefined ? {} : { totalPages: pages.totalPages }),
        ...(pages.currentPage === undefined ? {} : { currentPage: pages.currentPage }),
      };
      const book = withReadingDetails(newBook, { status, ...pages }, now);

      const saved = await this.store.save(book);
      if (saved) {
        await this.router.navigate(['/library']);
      } else {
        this.validationError.set('books.errors.save');
      }
    });
  }

  protected async cancel(): Promise<void> {
    if (
      this.addBookForm().dirty() &&
      this.document.defaultView &&
      !this.document.defaultView.confirm(this.transloco.translate('common.confirmDiscard'))
    ) {
      return;
    }
    await this.router.navigate(['/library']);
  }
}
