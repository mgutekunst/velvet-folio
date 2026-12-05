import { DOCUMENT } from '@angular/common';
import { Component, effect, inject, input, signal } from '@angular/core';
import { FormField, form, submit, validate } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AppNavigation } from '../../shared/app-navigation/app-navigation';
import { BOOK_STATUSES, Book, BookStatus, validatePageValues, withReadingDetails } from '../book';
import { BookStore } from '../book-store';

interface UpdateReadingFormModel {
  status: BookStatus;
  currentPage: string;
  totalPages: string;
}

@Component({
  selector: 'app-update-reading',
  imports: [AppNavigation, FormField, RouterLink, TranslocoPipe],
  templateUrl: './update-reading.html',
})
export class UpdateReading {
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly transloco = inject(TranslocoService);
  protected readonly store = inject(BookStore);

  readonly id = input.required<string>();
  protected readonly statuses = BOOK_STATUSES;
  protected readonly book = signal<Book | undefined>(undefined);
  protected readonly notFound = signal(false);
  protected readonly validationError = signal<string | undefined>(undefined);
  private readonly model = signal<UpdateReadingFormModel>({
    status: 'want-to-read',
    currentPage: '',
    totalPages: '',
  });
  protected readonly readingForm = form(this.model, (path) => {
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
  private readonly modelHydrated = signal(false);
  private previousStatus: BookStatus | undefined;

  constructor() {
    effect(() => {
      const id = this.id();
      if (this.store.booksResource.error() || !this.store.booksResource.hasValue()) {
        return;
      }

      const book = this.store.books().find((entry) => entry.id === id);
      if (!book) {
        this.book.set(undefined);
        this.notFound.set(true);
        this.previousStatus = undefined;
        return;
      }
      if (this.book()?.id === id) {
        return;
      }
      this.notFound.set(false);
      this.book.set(book);
      this.previousStatus = book.status;
      this.model.set({
        status: book.status,
        currentPage: book.currentPage?.toString() ?? '',
        totalPages: book.totalPages?.toString() ?? '',
      });
      this.modelHydrated.set(true);
    });
    effect(() => {
      const { status, totalPages } = this.model();
      if (!this.modelHydrated()) {
        return;
      }

      const previousStatus = this.previousStatus;
      this.previousStatus = status;
      if (previousStatus === undefined || previousStatus === status || status !== 'read') {
        return;
      }

      const pages = validatePageValues('', totalPages);
      if (typeof pages === 'string' || pages.totalPages === undefined) {
        return;
      }
      const currentPage = pages.totalPages.toString();
      this.model.update((model) => ({ ...model, currentPage }));
    });
  }

  protected retryLoad(): void {
    this.store.retry();
  }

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
    await submit(this.readingForm, async () => {
      const existing = this.book();
      if (!existing) {
        return;
      }

      const { status, currentPage, totalPages } = this.model();
      const pages = validatePageValues(currentPage, totalPages);
      if (typeof pages === 'string') {
        this.validationError.set(`books.validation.${pages}`);
        return;
      }

      const book = withReadingDetails(existing, { status, ...pages });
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
      this.readingForm().dirty() &&
      this.document.defaultView &&
      !this.document.defaultView.confirm(this.transloco.translate('common.confirmDiscard'))
    ) {
      return;
    }
    await this.router.navigate(['/library']);
  }
}
