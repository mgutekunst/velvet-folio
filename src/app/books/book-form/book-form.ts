import { DOCUMENT } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import {
  FormField,
  disabled,
  form,
  maxLength,
  required,
  submit,
  validate,
} from '@angular/forms/signals';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { BookLookupResult, BookLookupService } from '../book-lookup.service';
import { BOOK_STATUSES, BookStatus, validateCoverUrl, validatePageValues } from '../book';
import { CoverImageCompressionError, compressCoverImage } from '../cover-image';
import { BookCover } from '../book-cover/book-cover';
import { isValidIsbn, normalizeIsbn } from '../book-isbn';
import { IsbnScanner } from '../isbn-scanner/isbn-scanner';

export interface BookFormValue {
  title: string;
  author?: string;
  isbn?: string;
  coverUrl?: string;
  coverImage?: Blob | null;
  status: BookStatus;
  currentPage?: number;
  totalPages?: number;
}

interface BookFormModel {
  title: string;
  author: string;
  isbn: string;
  coverUrl: string;
  status: BookStatus;
  currentPage: string;
  totalPages: string;
}

type BookFormLookupState = { kind: 'idle' | 'loading' } | BookLookupResult;

function toModel(value: BookFormValue): BookFormModel {
  return {
    title: value.title,
    author: value.author ?? '',
    isbn: value.isbn ?? '',
    coverUrl: value.coverUrl ?? '',
    status: value.status,
    currentPage: value.currentPage?.toString() ?? '',
    totalPages: value.totalPages?.toString() ?? '',
  };
}

@Component({
  selector: 'app-book-form',
  imports: [BookCover, FormField, IsbnScanner, TranslocoPipe],
  templateUrl: './book-form.html',
  host: { class: 'flex flex-col gap-space-lg' },
})
export class BookForm {
  private readonly document = inject(DOCUMENT);
  private readonly transloco = inject(TranslocoService);
  private readonly bookLookup = inject(BookLookupService);
  private lookupRequestId = 0;

  readonly mode = input<'add' | 'reading' | 'edit'>('add');
  readonly initialValue = input<BookFormValue>({ title: '', status: 'want-to-read' });
  readonly coverBookId = input<string | undefined>();
  readonly hasStoredCover = input(false);
  readonly coverUpdatedAt = input<number | undefined>();
  readonly saveError = input<string | undefined>();
  readonly saving = input(false);
  readonly saved = output<BookFormValue>();
  readonly edited = output<void>();
  readonly cancelled = output<void>();

  protected readonly statuses = BOOK_STATUSES;
  protected readonly lookupState = signal<BookFormLookupState>({ kind: 'idle' });
  protected readonly scannerOpen = signal(false);
  protected readonly fieldPrefix = computed(() => (this.mode() === 'reading' ? 'reading' : 'book'));
  protected readonly coverImage = linkedSignal<Blob | null | undefined>(
    () => this.initialValue().coverImage,
  );
  protected readonly coverImageError = signal<string | undefined>(undefined);
  protected readonly compressingCoverImage = signal(false);
  protected readonly model = linkedSignal(() => toModel(this.initialValue()));
  protected readonly hasRemovableCover = computed(
    () => this.coverImage() !== null && (this.coverImage() !== undefined || this.hasStoredCover()),
  );
  protected readonly showCoverPreview = computed(() => {
    const image = this.coverImage();
    if (image !== undefined && image !== null) {
      return true;
    }
    if (this.model().coverUrl) {
      return true;
    }
    return image === undefined && this.hasStoredCover();
  });
  protected readonly bookForm = form(this.model, (path) => {
    required(path.title, { message: 'books.validation.emptyTitle' });
    validate(path.title, ({ value }) =>
      value().trim() ? undefined : { kind: 'whitespace', message: 'books.validation.emptyTitle' },
    );
    maxLength(path.title, 200, { message: 'books.validation.titleTooLong' });
    maxLength(path.author, 160, { message: 'books.validation.authorTooLong' });
    validate(path.isbn, ({ value }) => {
      const isbn = normalizeIsbn(value());
      return this.mode() !== 'reading' && isbn && !isValidIsbn(isbn)
        ? { kind: 'invalid-isbn', message: 'books.validation.isbn' }
        : undefined;
    });
    validate(path.coverUrl, ({ value }) =>
      validateCoverUrl(value()) === null
        ? { kind: 'invalid-cover', message: 'books.validation.coverUrl' }
        : undefined,
    );
    validate(path.status, ({ value }) =>
      BOOK_STATUSES.includes(value())
        ? undefined
        : { kind: 'invalid-status', message: 'books.validation.status' },
    );
    validate(path.totalPages, ({ value }) => {
      const pages = validatePageValues('', value());
      return pages === 'invalid-total'
        ? { kind: pages, message: `books.validation.${pages}` }
        : undefined;
    });
    disabled(path.currentPage, {
      when: ({ valueOf }) => valueOf(path.status) === 'read',
    });
    validate(path.currentPage, ({ value, valueOf }) => {
      if (valueOf(path.status) === 'read') {
        return undefined;
      }

      const pages = validatePageValues(value(), valueOf(path.totalPages));
      return pages === 'invalid-current' || pages === 'current-exceeds-total'
        ? { kind: pages, message: `books.validation.${pages}` }
        : undefined;
    });
  });

  constructor() {
    effect(() => {
      const { status, totalPages, currentPage } = this.model();
      if (status !== 'read') {
        return;
      }

      const pages = validatePageValues('', totalPages);
      if (typeof pages === 'string' || pages.totalPages === undefined) {
        return;
      }
      const completedPage = pages.totalPages.toString();
      if (currentPage !== completedPage) {
        this.model.update((model) => ({ ...model, currentPage: completedPage }));
      }
    });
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

  protected isbnChanged(): void {
    this.lookupRequestId += 1;
    this.lookupState.set({ kind: 'idle' });
    this.edited.emit();
  }

  protected toggleScanner(): void {
    if (this.scannerOpen()) {
      this.closeScanner();
      return;
    }
    this.scannerOpen.set(true);
  }

  protected closeScanner(): void {
    this.scannerOpen.set(false);
  }

  protected async isbnScanned(isbn: string): Promise<void> {
    this.scannerOpen.set(false);
    this.model.update((model) => ({ ...model, isbn: normalizeIsbn(isbn) }));
    this.isbnChanged();
    await this.lookupIsbn();
  }

  protected async lookupIsbn(): Promise<void> {
    const requestId = ++this.lookupRequestId;
    this.lookupState.set({ kind: 'loading' });
    const result = await this.bookLookup.lookup(this.model().isbn);
    if (requestId !== this.lookupRequestId) {
      return;
    }

    this.lookupState.set(result);
    if (result.kind !== 'match') {
      return;
    }

    this.model.update((current) => ({
      ...current,
      ...(current.title.trim() || !result.title ? {} : { title: result.title }),
      ...(current.author.trim() || !result.author ? {} : { author: result.author }),
      ...(current.totalPages.trim() || result.totalPages === undefined
        ? {}
        : { totalPages: result.totalPages.toString() }),
      ...(current.coverUrl.trim() || !result.coverUrl ? {} : { coverUrl: result.coverUrl }),
    }));
  }

  protected async save(event: SubmitEvent): Promise<void> {
    event.preventDefault();
    await submit(this.bookForm, async () => {
      const model = this.model();
      const currentPage =
        model.status === 'read' && model.totalPages.trim() ? model.totalPages : model.currentPage;
      let pages = validatePageValues(currentPage, model.totalPages);
      if (model.status === 'read' && !model.totalPages.trim() && pages === 'invalid-current') {
        pages = {};
      }
      const coverUrl = validateCoverUrl(model.coverUrl);
      const isbn = normalizeIsbn(model.isbn);
      if (typeof pages === 'string' || coverUrl === null) {
        return;
      }

      this.saved.emit({
        title: model.title.trim(),
        ...(model.author.trim() ? { author: model.author.trim() } : {}),
        ...(isbn ? { isbn } : {}),
        ...(coverUrl ? { coverUrl } : {}),
        ...(this.coverImage() === undefined ? {} : { coverImage: this.coverImage() }),
        status: model.status,
        ...(pages.currentPage === undefined ? {} : { currentPage: pages.currentPage }),
        ...(pages.totalPages === undefined ? {} : { totalPages: pages.totalPages }),
      });
    });
  }

  protected async selectCoverImage(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const selectedFile = input.files?.[0];
    input.value = '';
    if (!selectedFile) {
      return;
    }

    this.coverImageError.set(undefined);
    this.compressingCoverImage.set(true);
    try {
      this.coverImage.set(await compressCoverImage(selectedFile));
      this.edited.emit();
    } catch (error) {
      const failure = error instanceof CoverImageCompressionError ? error.failure : 'unsupported';
      this.coverImageError.set(`books.errors.coverImage.${failure}`);
    } finally {
      this.compressingCoverImage.set(false);
    }
  }

  protected removeCoverImage(): void {
    this.coverImage.set(null);
    this.coverImageError.set(undefined);
    this.edited.emit();
  }

  protected cancel(): void {
    if (
      this.bookForm().dirty() &&
      this.document.defaultView &&
      !this.document.defaultView.confirm(this.transloco.translate('common.confirmDiscard'))
    ) {
      return;
    }
    this.cancelled.emit();
  }
}
