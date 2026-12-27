export const BOOK_STATUSES = ['want-to-read', 'currently-reading', 'read'] as const;

export type BookStatus = (typeof BOOK_STATUSES)[number];
export type BookId = string;

export interface Book {
  id: BookId;
  title: string;
  author?: string;
  isbn?: string;
  coverUrl?: string;
  coverImage?: Blob;
  hasCover?: boolean;
  coverUpdatedAt?: number;
  status: BookStatus;
  totalPages?: number;
  currentPage?: number;
  createdAt: number;
  updatedAt?: number;
  completedAt?: number;
}

export interface ReadingDetails {
  status: BookStatus;
  totalPages?: number;
  currentPage?: number;
}

export function getProgress(book: Book): number | undefined {
  if (book.currentPage === undefined || book.totalPages === undefined) {
    return undefined;
  }

  return Math.round((book.currentPage / book.totalPages) * 100);
}

export function withReadingDetails(book: Book, details: ReadingDetails, now = Date.now()): Book {
  const enteredRead = book.status !== 'read' && details.status === 'read';
  const leftRead = book.status === 'read' && details.status !== 'read';
  const currentPage =
    details.status === 'read' && details.totalPages !== undefined
      ? details.totalPages
      : details.currentPage;

  return {
    ...book,
    status: details.status,
    ...(details.totalPages === undefined
      ? { totalPages: undefined }
      : { totalPages: details.totalPages }),
    ...(currentPage === undefined ? { currentPage: undefined } : { currentPage }),
    ...(enteredRead ? { completedAt: now } : leftRead ? { completedAt: undefined } : {}),
  };
}

export function validatePageValues(
  currentPageInput: string,
  totalPagesInput: string,
):
  | { currentPage?: number; totalPages?: number }
  | 'invalid-total'
  | 'invalid-current'
  | 'current-exceeds-total' {
  const totalPages = parseOptionalInteger(totalPagesInput);
  if (totalPages === null || (totalPages !== undefined && totalPages < 1)) {
    return 'invalid-total';
  }

  const currentPage = parseOptionalInteger(currentPageInput);
  if (currentPage === null || (currentPage !== undefined && currentPage < 0)) {
    return 'invalid-current';
  }

  if (totalPages !== undefined && currentPage !== undefined && currentPage > totalPages) {
    return 'current-exceeds-total';
  }

  return {
    ...(totalPages === undefined ? {} : { totalPages }),
    ...(currentPage === undefined ? {} : { currentPage }),
  };
}

function parseOptionalInteger(value: string): number | undefined | null {
  const trimmed = value.trim();
  if (trimmed === '') {
    return undefined;
  }

  if (!/^\d+$/.test(trimmed)) {
    return null;
  }

  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

export function validateCoverUrl(value: string): string | undefined | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }

  try {
    const url = new URL(trimmed);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}
