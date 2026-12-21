import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequestGet } from '../../../functions/api/isbn/[isbn]';

interface ContextOptions {
  isbn: string;
  key?: string;
}

function createCache() {
  const entries = new Map<string, Response>();
  const cache = {
    match: vi.fn(async (request: Request) => entries.get(request.url)?.clone()),
    put: vi.fn(async (request: Request, response: Response) => {
      entries.set(request.url, response.clone());
    }),
  };
  return { cache, entries };
}

function createContext({ isbn, key }: ContextOptions) {
  const pending: Promise<unknown>[] = [];
  const request = new Request(`https://velvetfolio.pages.dev/api/isbn/${encodeURIComponent(isbn)}`);
  return {
    pending,
    context: {
      request,
      params: { isbn },
      env: key === undefined ? {} : { GOOGLE_BOOKS_KEY: key },
      waitUntil: (promise: Promise<unknown>) => {
        pending.push(promise);
      },
    },
  };
}

function googleResponse(payload: unknown): Response {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

function matchPayload(isbn: string) {
  return {
    totalItems: 1,
    items: [
      {
        volumeInfo: {
          title: 'Ausgebrannt',
          subtitle: 'Thriller',
          authors: ['Andreas Eschbach'],
          pageCount: 901,
          industryIdentifiers: [{ type: 'ISBN_13', identifier: isbn }],
          imageLinks: {
            thumbnail: 'http://books.google.com/books/content?id=test&printsec=frontcover&zoom=1',
          },
        },
      },
    ],
  };
}

describe('onRequestGet ISBN lookup function', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('rejects an invalid ISBN before touching the cache or Google', async () => {
    const { cache } = createCache();
    vi.stubGlobal('caches', { default: cache });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { context } = createContext({ isbn: '0306406153', key: 'test-key' });

    const response = await onRequestGet(context);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ kind: 'invalid-isbn' });
    expect(cache.match).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns 503 without calling Google when the key is missing', async () => {
    const { cache } = createCache();
    vi.stubGlobal('caches', { default: cache });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { context, pending } = createContext({ isbn: '9783838706030' });

    const response = await onRequestGet(context);
    await Promise.all(pending);

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({ kind: 'request-failure' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('looks up Google Books with the key server-side and caches a match', async () => {
    const { cache, entries } = createCache();
    vi.stubGlobal('caches', { default: cache });
    const fetchMock = vi.fn(async (_input: string | URL | Request, _init?: RequestInit) =>
      googleResponse(matchPayload('9783838706030')),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { context, pending } = createContext({
      isbn: '978-3-8387-0603-0',
      key: 'test-key',
    });

    const response = await onRequestGet(context);
    await Promise.all(pending);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/json');
    await expect(response.json()).resolves.toEqual({
      kind: 'match',
      title: 'Ausgebrannt: Thriller',
      author: 'Andreas Eschbach',
      totalPages: 901,
      coverUrl: 'https://books.google.com/books/content?id=test&printsec=frontcover&zoom=1',
    });

    const calledUrl = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(calledUrl.origin + calledUrl.pathname).toBe(
      'https://www.googleapis.com/books/v1/volumes',
    );
    expect(calledUrl.searchParams.get('q')).toBe('isbn:9783838706030');
    expect(calledUrl.searchParams.get('key')).toBe('test-key');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(cache.put).toHaveBeenCalledTimes(1);

    const cached = entries.get('https://velvetfolio.pages.dev/api/isbn/9783838706030?v=2');
    expect(cached?.headers.get('cache-control')).toBe('max-age=2592000');
  });

  it('caches a no-match response for a shorter time', async () => {
    const { cache, entries } = createCache();
    vi.stubGlobal('caches', { default: cache });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => googleResponse({ totalItems: 0 })),
    );
    const { context, pending } = createContext({ isbn: '9783838706030', key: 'test-key' });

    const response = await onRequestGet(context);
    await Promise.all(pending);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ kind: 'no-match' });
    const cached = entries.get('https://velvetfolio.pages.dev/api/isbn/9783838706030?v=2');
    expect(cached?.headers.get('cache-control')).toBe('max-age=86400');
  });

  it('serves a cached response without calling Google', async () => {
    const { cache, entries } = createCache();
    vi.stubGlobal('caches', { default: cache });
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const cachedResponse = new Response(JSON.stringify({ kind: 'match', title: 'Cached Book' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
    entries.set('https://velvetfolio.pages.dev/api/isbn/9783838706030?v=2', cachedResponse);
    const { context } = createContext({ isbn: '9783838706030', key: 'test-key' });

    const response = await onRequestGet(context);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ kind: 'match', title: 'Cached Book' });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('returns 502 and caches nothing when Google responds with an error status', async () => {
    const { cache } = createCache();
    vi.stubGlobal('caches', { default: cache });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('quota exceeded', { status: 429 })),
    );
    const { context, pending } = createContext({ isbn: '9783838706030', key: 'secret-key' });

    const response = await onRequestGet(context);
    await Promise.all(pending);

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({ kind: 'request-failure' });
    expect(cache.put).not.toHaveBeenCalled();
    const logged = vi.mocked(console.error).mock.calls.flat().join(' ');
    expect(logged).not.toContain('secret-key');
  });

  it('returns 502 when the network request fails', async () => {
    const { cache } = createCache();
    vi.stubGlobal('caches', { default: cache });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('network down');
      }),
    );
    const { context, pending } = createContext({ isbn: '9783838706030', key: 'test-key' });

    const response = await onRequestGet(context);
    await Promise.all(pending);

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({ kind: 'request-failure' });
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('returns 502 when the response body is not valid JSON', async () => {
    const { cache } = createCache();
    vi.stubGlobal('caches', { default: cache });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('not json', { status: 200 })),
    );
    const { context, pending } = createContext({ isbn: '9783838706030', key: 'test-key' });

    const response = await onRequestGet(context);
    await Promise.all(pending);

    expect(response.status).toBe(502);
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('returns 502 when Google returns an invalid payload shape', async () => {
    const { cache } = createCache();
    vi.stubGlobal('caches', { default: cache });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => googleResponse({ totalItems: 1, items: 'nope' })),
    );
    const { context, pending } = createContext({ isbn: '9783838706030', key: 'test-key' });

    const response = await onRequestGet(context);
    await Promise.all(pending);

    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({ kind: 'request-failure' });
    expect(cache.put).not.toHaveBeenCalled();
  });
});
