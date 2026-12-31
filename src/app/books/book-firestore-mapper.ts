import { BOOK_STATUSES, Book, BookId, BookStatus } from './book';

export type BookDocument = {
  title: string;
  author?: string;
  isbn?: string;
  coverUrl?: string;
  status: BookStatus;
  totalPages?: number;
  currentPage?: number;
  createdAt: Date;
  updatedAt?: Date;
  completedAt?: Date;
  hasCover?: boolean;
  coverUpdatedAt?: Date;
};

export interface BookCoverMetadata {
  hasCover: boolean;
  coverUpdatedAt?: number;
}

export function toBookDocument(book: Book, cover: BookCoverMetadata): BookDocument {
  const author = nonEmptyString(book.author);
  const isbn = nonEmptyString(book.isbn);
  const coverUrl = nonEmptyString(book.coverUrl);

  return {
    title: book.title,
    ...(author === undefined ? {} : { author }),
    ...(isbn === undefined ? {} : { isbn }),
    ...(coverUrl === undefined ? {} : { coverUrl }),
    status: book.status,
    ...(book.totalPages === undefined ? {} : { totalPages: book.totalPages }),
    ...(book.currentPage === undefined ? {} : { currentPage: book.currentPage }),
    createdAt: new Date(book.createdAt),
    ...(book.updatedAt === undefined ? {} : { updatedAt: new Date(book.updatedAt) }),
    ...(book.completedAt === undefined ? {} : { completedAt: new Date(book.completedAt) }),
    ...(cover.hasCover ? { hasCover: true } : {}),
    ...(cover.hasCover && cover.coverUpdatedAt !== undefined
      ? { coverUpdatedAt: new Date(cover.coverUpdatedAt) }
      : {}),
  };
}

export function fromBookDocument(id: BookId, data: unknown): Book | null {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    return null;
  }

  const record = data as Record<string, unknown>;
  const title = record['title'];
  if (typeof title !== 'string' || title.trim() === '') {
    return null;
  }

  const status = record['status'];
  if (!isBookStatus(status)) {
    return null;
  }

  const createdAt = timestampToMillis(record['createdAt']);
  if (createdAt === undefined) {
    return null;
  }

  const author = nonEmptyString(record['author']);
  const isbn = nonEmptyString(record['isbn']);
  const coverUrl = nonEmptyString(record['coverUrl']);
  const totalPages = positiveInteger(record['totalPages']);
  const currentPageValue = nonNegativeInteger(record['currentPage']);
  const currentPage =
    currentPageValue !== undefined &&
    (totalPages === undefined || currentPageValue <= totalPages)
      ? currentPageValue
      : undefined;
  const updatedAt = timestampToMillis(record['updatedAt']);
  const completedAt = timestampToMillis(record['completedAt']);
  const hasCover = record['hasCover'] === true;
  const coverUpdatedAt = timestampToMillis(record['coverUpdatedAt']);

  return {
    id,
    title,
    ...(author === undefined ? {} : { author }),
    ...(isbn === undefined ? {} : { isbn }),
    ...(coverUrl === undefined ? {} : { coverUrl }),
    status,
    ...(totalPages === undefined ? {} : { totalPages }),
    ...(currentPage === undefined ? {} : { currentPage }),
    createdAt,
    ...(updatedAt === undefined ? {} : { updatedAt }),
    ...(completedAt === undefined ? {} : { completedAt }),
    ...(hasCover ? { hasCover: true } : {}),
    ...(coverUpdatedAt === undefined ? {} : { coverUpdatedAt }),
  };
}

function isBookStatus(value: unknown): value is BookStatus {
  return (
    typeof value === 'string' && (BOOK_STATUSES as readonly string[]).includes(value)
  );
}

function nonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

function positiveInteger(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0
    ? value
    : undefined;
}

function nonNegativeInteger(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? value
    : undefined;
}

function timestampToMillis(value: unknown): number | undefined {
  if (value instanceof Date) {
    const millis = value.getTime();
    return Number.isFinite(millis) ? millis : undefined;
  }

  if (typeof value !== 'object' || value === null) {
    return undefined;
  }

  const toMillis = (value as { toMillis?: unknown }).toMillis;
  if (typeof toMillis !== 'function') {
    return undefined;
  }

  try {
    const millis: unknown = toMillis.call(value);
    return typeof millis === 'number' && Number.isFinite(millis) ? millis : undefined;
  } catch {
    return undefined;
  }
}
