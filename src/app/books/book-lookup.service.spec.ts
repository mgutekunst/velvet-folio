import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
  TestRequest,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BookLookupService } from './book-lookup.service';

const LOOKUP_URL = '/api/isbn/';

describe('BookLookupService', () => {
  let service: BookLookupService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(BookLookupService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  function expectLookupRequest(isbn: string): TestRequest {
    return http.expectOne((entry) => entry.url === `${LOOKUP_URL}${isbn}`);
  }

  function expectNoLookupRequest(): void {
    http.expectNone((entry) => entry.url.startsWith(LOOKUP_URL));
  }

  it('looks up a valid ISBN through the same-origin lookup endpoint', async () => {
    const result = service.lookup('978-0-306-40615-7');
    const request = expectLookupRequest('9780306406157');

    expect(request.request.method).toBe('GET');

    request.flush({
      kind: 'match',
      title: 'A Book',
      author: 'A. Writer',
      totalPages: 240,
      coverUrl: 'https://books.google.com/books/content?id=abc',
    });

    await expect(result).resolves.toEqual({
      kind: 'match',
      title: 'A Book',
      author: 'A. Writer',
      totalPages: 240,
      coverUrl: 'https://books.google.com/books/content?id=abc',
    });
  });

  it('returns a partial match when some metadata is absent', async () => {
    const result = service.lookup('0306406152');
    expectLookupRequest('0306406152').flush({ kind: 'match', title: 'A Book' });

    await expect(result).resolves.toEqual({ kind: 'match', title: 'A Book' });
  });

  it('returns a cover-only match', async () => {
    const result = service.lookup('0306406152');
    expectLookupRequest('0306406152').flush({
      kind: 'match',
      coverUrl: 'https://books.google.com/books/content?id=abc',
    });

    await expect(result).resolves.toEqual({
      kind: 'match',
      coverUrl: 'https://books.google.com/books/content?id=abc',
    });
  });

  it('distinguishes no match from invalid ISBN without sending an invalid request', async () => {
    await expect(service.lookup('0306406153')).resolves.toEqual({ kind: 'invalid-isbn' });
    expectNoLookupRequest();

    const result = service.lookup('0306406152');
    expectLookupRequest('0306406152').flush({ kind: 'no-match' });

    await expect(result).resolves.toEqual({ kind: 'no-match' });
  });

  it('returns a request failure when the network fails', async () => {
    const result = service.lookup('0306406152');
    expectLookupRequest('0306406152').error(new ProgressEvent('error'));

    await expect(result).resolves.toEqual({ kind: 'request-failure' });
  });

  it('returns a request failure when the lookup endpoint responds with an error status', async () => {
    const result = service.lookup('0306406152');
    expectLookupRequest('0306406152').flush(
      { kind: 'request-failure' },
      { status: 502, statusText: 'Bad Gateway' },
    );

    await expect(result).resolves.toEqual({ kind: 'request-failure' });
  });

  it('returns a request failure for a malformed match response', async () => {
    const malformedPayloads: (string | number | null | Record<string, unknown> | unknown[])[] = [
      'not a record',
      null,
      [],
      {},
      { kind: 'unknown' },
      { kind: 'match' },
      { kind: 'match', title: 42 },
      { kind: 'match', author: '   ' },
      { kind: 'match', title: 'A Book', totalPages: 0 },
      { kind: 'match', title: 'A Book', totalPages: '240' },
      { kind: 'match', title: 'A Book', coverUrl: 42 },
      { kind: 'match', title: 'A Book', coverUrl: 'http://books.google.com/cover.jpg' },
      { kind: 'match', title: 'A Book', coverUrl: 'not a url' },
    ];

    for (const payload of malformedPayloads) {
      const result = service.lookup('0306406152');
      expectLookupRequest('0306406152').flush(payload);
      await expect(result).resolves.toEqual({ kind: 'request-failure' });
    }
  });

  it('caches successful results and no-match responses by normalized ISBN', async () => {
    const match = service.lookup('0306406152');
    expectLookupRequest('0306406152').flush({ kind: 'match', title: 'A Book' });
    await expect(match).resolves.toEqual({ kind: 'match', title: 'A Book' });

    await expect(service.lookup('0-306-40615-2')).resolves.toEqual({
      kind: 'match',
      title: 'A Book',
    });
    expectNoLookupRequest();

    const noMatch = service.lookup('9780306406157');
    expectLookupRequest('9780306406157').flush({ kind: 'no-match' });
    await expect(noMatch).resolves.toEqual({ kind: 'no-match' });

    await expect(service.lookup('978-0-306-40615-7')).resolves.toEqual({ kind: 'no-match' });
    expectNoLookupRequest();
  });

  it('does not cache request failures', async () => {
    const failed = service.lookup('0306406152');
    expectLookupRequest('0306406152').error(new ProgressEvent('error'));
    await expect(failed).resolves.toEqual({ kind: 'request-failure' });

    const retried = service.lookup('0306406152');
    expectLookupRequest('0306406152').flush({ kind: 'match', title: 'A Book' });
    await expect(retried).resolves.toEqual({ kind: 'match', title: 'A Book' });
  });

  it('deduplicates concurrent lookups for the same normalized ISBN', async () => {
    const first = service.lookup('0306406152');
    const second = service.lookup('0-306-40615-2');

    const requests = http.match((entry) => entry.url.startsWith(LOOKUP_URL));
    expect(requests).toHaveLength(1);
    expect(requests[0].request.url).toBe(`${LOOKUP_URL}0306406152`);
    requests[0].flush({ kind: 'match', title: 'A Book' });

    await expect(first).resolves.toEqual({ kind: 'match', title: 'A Book' });
    await expect(second).resolves.toEqual({ kind: 'match', title: 'A Book' });
  });
});
