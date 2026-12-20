import { normalizeIsbn } from '../../src/app/books/book-isbn';

export type GoogleBooksLookupResult =
  | { kind: 'match'; title?: string; author?: string; totalPages?: number }
  | { kind: 'no-match' }
  | { kind: 'invalid-response' };

interface LookupMetadata {
  title?: string;
  author?: string;
  totalPages?: number;
}

export function parseGoogleBooksResponse(
  payload: unknown,
  requestedIsbn: string,
): GoogleBooksLookupResult {
  const response = asRecord(payload);
  if (!response) {
    return { kind: 'invalid-response' };
  }

  const itemsValue = response['items'];
  if (itemsValue !== undefined && !Array.isArray(itemsValue)) {
    return { kind: 'invalid-response' };
  }

  const items = itemsValue ?? [];
  if (items.length === 0) {
    const totalItems = response['totalItems'];
    return totalItems === 0 || totalItems === undefined
      ? { kind: 'no-match' }
      : { kind: 'invalid-response' };
  }

  const volumeInfos = items
    .map((item) => asRecord(asRecord(item)?.['volumeInfo']))
    .filter((volumeInfo): volumeInfo is Record<string, unknown> => volumeInfo !== undefined);
  if (volumeInfos.length === 0) {
    return { kind: 'invalid-response' };
  }

  const requested = normalizeIsbn(requestedIsbn);
  const matching = volumeInfos.find((volumeInfo) =>
    hasIsbn(volumeInfo['industryIdentifiers'], requested),
  );
  const metadata = extractMetadata(matching ?? volumeInfos[0]);
  if (
    metadata.title === undefined &&
    metadata.author === undefined &&
    metadata.totalPages === undefined
  ) {
    return { kind: 'invalid-response' };
  }

  return { kind: 'match', ...metadata };
}

function hasIsbn(value: unknown, normalizedIsbn: string): boolean {
  if (!Array.isArray(value)) {
    return false;
  }
  return value.some((entry) => {
    const identifier = asRecord(entry);
    const type = identifier?.['type'];
    const rawIdentifier = identifier?.['identifier'];
    if (type !== 'ISBN_10' && type !== 'ISBN_13') {
      return false;
    }
    return typeof rawIdentifier === 'string' && normalizeIsbn(rawIdentifier) === normalizedIsbn;
  });
}

function extractMetadata(volumeInfo: Record<string, unknown>): LookupMetadata {
  const title = composeTitle(
    nonEmptyString(volumeInfo['title']),
    nonEmptyString(volumeInfo['subtitle']),
  );
  const authorsValue = volumeInfo['authors'];
  const authors = Array.isArray(authorsValue)
    ? authorsValue.map(nonEmptyString).filter((author): author is string => author !== undefined)
    : [];
  const author = authors.length > 0 ? authors.join(', ') : undefined;
  const pageCount = volumeInfo['pageCount'];
  const totalPages =
    typeof pageCount === 'number' && Number.isSafeInteger(pageCount) && pageCount > 0
      ? pageCount
      : undefined;

  return {
    ...(title ? { title } : {}),
    ...(author ? { author } : {}),
    ...(totalPages === undefined ? {} : { totalPages }),
  };
}

function composeTitle(title: string | undefined, subtitle: string | undefined): string | undefined {
  if (title && subtitle) {
    return `${title}: ${subtitle}`;
  }
  return title ?? subtitle;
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
