import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { validateCoverUrl } from './book';
import { isValidIsbn, normalizeIsbn } from './book-isbn';

export interface BookLookupMetadata {
  title?: string;
  author?: string;
  totalPages?: number;
  coverUrl?: string;
}

export type BookLookupResult =
  | { kind: 'invalid-isbn' }
  | { kind: 'no-match' }
  | { kind: 'request-failure' }
  | ({ kind: 'match' } & BookLookupMetadata);

@Injectable({ providedIn: 'root' })
export class BookLookupService {
  private readonly http = inject(HttpClient);
  private readonly cachedResults = new Map<string, BookLookupResult>();
  private readonly inFlightRequests = new Map<string, Promise<BookLookupResult>>();

  async lookup(input: string): Promise<BookLookupResult> {
    const isbn = normalizeIsbn(input);
    if (!isValidIsbn(isbn)) {
      return { kind: 'invalid-isbn' };
    }

    const cached = this.cachedResults.get(isbn);
    if (cached) {
      return cached;
    }

    const inFlight = this.inFlightRequests.get(isbn);
    if (inFlight) {
      return inFlight;
    }

    const request = this.fetchResult(isbn);
    this.inFlightRequests.set(isbn, request);

    try {
      const result = await request;
      if (result.kind === 'match' || result.kind === 'no-match') {
        this.cachedResults.set(isbn, result);
      }
      return result;
    } finally {
      this.inFlightRequests.delete(isbn);
    }
  }

  private async fetchResult(isbn: string): Promise<BookLookupResult> {
    try {
      const payload = await firstValueFrom(
        this.http.get<unknown>(`/api/isbn/${encodeURIComponent(isbn)}`),
      );
      return parseLookupResponse(payload);
    } catch {
      return { kind: 'request-failure' };
    }
  }
}

function parseLookupResponse(payload: unknown): BookLookupResult {
  const response = asRecord(payload);
  const kind = response?.['kind'];
  if (kind === 'no-match') {
    return { kind: 'no-match' };
  }
  if (kind !== 'match' || !response) {
    return { kind: 'request-failure' };
  }

  const titleValue = response['title'];
  const authorValue = response['author'];
  const totalPagesValue = response['totalPages'];
  const coverUrlValue = response['coverUrl'];
  const title = titleValue === undefined ? undefined : nonEmptyString(titleValue);
  const author = authorValue === undefined ? undefined : nonEmptyString(authorValue);
  const totalPages =
    typeof totalPagesValue === 'number' &&
    Number.isSafeInteger(totalPagesValue) &&
    totalPagesValue > 0
      ? totalPagesValue
      : undefined;
  const coverUrl =
    typeof coverUrlValue === 'string' ? (validateCoverUrl(coverUrlValue) ?? undefined) : undefined;

  if (
    (titleValue !== undefined && title === undefined) ||
    (authorValue !== undefined && author === undefined) ||
    (totalPagesValue !== undefined && totalPages === undefined) ||
    (coverUrlValue !== undefined && coverUrl === undefined) ||
    (title === undefined &&
      author === undefined &&
      totalPages === undefined &&
      coverUrl === undefined)
  ) {
    return { kind: 'request-failure' };
  }

  return {
    kind: 'match',
    ...(title ? { title } : {}),
    ...(author ? { author } : {}),
    ...(totalPages === undefined ? {} : { totalPages }),
    ...(coverUrl ? { coverUrl } : {}),
  };
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return undefined;
  }
  return value as Record<string, unknown>;
}

function nonEmptyString(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}
