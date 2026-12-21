import { isValidIsbn, normalizeIsbn } from '../../../src/app/books/book-isbn';
import { parseGoogleBooksResponse } from '../../_lib/google-books';

interface PagesContext {
  request: Request;
  params: { isbn: string };
  env: { GOOGLE_BOOKS_KEY?: string };
  waitUntil(promise: Promise<unknown>): void;
}

interface EdgeCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}

const GOOGLE_BOOKS_API_URL = 'https://www.googleapis.com/books/v1/volumes';
const REQUEST_TIMEOUT_MS = 8000;
const MATCH_CACHE_CONTROL = 'max-age=2592000';
const NO_MATCH_CACHE_CONTROL = 'max-age=86400';
const CACHE_VERSION = '2';

export async function onRequestGet(context: PagesContext): Promise<Response> {
  const isbn = normalizeIsbn(context.params.isbn);
  if (!isValidIsbn(isbn)) {
    return jsonResponse({ kind: 'invalid-isbn' }, 400);
  }

  const cache = defaultCache();
  const cacheKey = new Request(
    new URL(
      `/api/isbn/${encodeURIComponent(isbn)}?v=${CACHE_VERSION}`,
      context.request.url,
    ).toString(),
    { method: 'GET' },
  );
  const cached = await cache?.match(cacheKey);
  if (cached) {
    return cached;
  }

  const apiKey = context.env.GOOGLE_BOOKS_KEY?.trim();
  if (!apiKey) {
    console.error('Google Books lookup failed: GOOGLE_BOOKS_KEY is not configured.');
    return jsonResponse({ kind: 'request-failure' }, 503);
  }

  let payload: unknown;
  try {
    payload = await fetchGoogleBooks(isbn, apiKey);
  } catch (error) {
    console.error(`Google Books lookup failed: ${describeFailure(error, apiKey)}`);
    return jsonResponse({ kind: 'request-failure' }, 502);
  }

  const result = parseGoogleBooksResponse(payload, isbn);
  if (result.kind === 'invalid-response') {
    console.error('Google Books lookup failed: unexpected response shape.');
    return jsonResponse({ kind: 'request-failure' }, 502);
  }

  const cacheControl = result.kind === 'match' ? MATCH_CACHE_CONTROL : NO_MATCH_CACHE_CONTROL;
  const response = jsonResponse(result, 200, cacheControl);
  if (cache) {
    context.waitUntil(cache.put(cacheKey, response.clone()));
  }
  return response;
}

async function fetchGoogleBooks(isbn: string, apiKey: string): Promise<unknown> {
  const url = new URL(GOOGLE_BOOKS_API_URL);
  url.searchParams.set('q', `isbn:${isbn}`);
  url.searchParams.set('key', apiKey);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url.toString(), { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`Google Books responded with status ${response.status}.`);
    }
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

function describeFailure(error: unknown, apiKey: string): string {
  const name = error instanceof Error ? error.name : 'UnknownError';
  const message = error instanceof Error ? error.message : String(error);
  return `${name}: ${message}`.replaceAll(apiKey, '[redacted]');
}

function defaultCache(): EdgeCache | undefined {
  const storage = (globalThis as unknown as { caches?: { default?: EdgeCache } }).caches;
  return storage?.default;
}

function jsonResponse(body: unknown, status: number, cacheControl?: string): Response {
  const headers = new Headers({ 'content-type': 'application/json' });
  if (cacheControl !== undefined) {
    headers.set('cache-control', cacheControl);
  }
  return new Response(JSON.stringify(body), { status, headers });
}
