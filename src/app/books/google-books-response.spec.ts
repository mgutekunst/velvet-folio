import { describe, expect, it } from 'vitest';
import ausgebrannt from './fixtures/google-books-ausgebrannt.json';
import { parseGoogleBooksResponse } from '../../../functions/_lib/google-books';

describe('parseGoogleBooksResponse', () => {
  it('parses the Ausgebrannt fixture for ISBN-13 and ISBN-10', () => {
    const expected = {
      kind: 'match',
      title: 'Ausgebrannt: Thriller',
      author: 'Andreas Eschbach',
      totalPages: 901,
      coverUrl:
        'https://books.google.com/books/content?id=DhXxOi7-LgsC&printsec=frontcover&img=1&zoom=1&edge=curl&source=gbs_api',
    };

    expect(parseGoogleBooksResponse(ausgebrannt, '9783838706030')).toEqual(expected);
    expect(parseGoogleBooksResponse(ausgebrannt, '383870603X')).toEqual(expected);
  });

  it('upgrades thumbnail links to HTTPS and falls back to smallThumbnail', () => {
    const thumbnailPayload = {
      items: [
        {
          volumeInfo: {
            title: 'A Book',
            imageLinks: {
              thumbnail: 'http://books.google.com/books/content?id=abc&zoom=1',
              smallThumbnail: 'https://books.google.com/books/content?id=abc&zoom=5',
            },
          },
        },
      ],
    };
    expect(parseGoogleBooksResponse(thumbnailPayload, '0306406152')).toEqual({
      kind: 'match',
      title: 'A Book',
      coverUrl: 'https://books.google.com/books/content?id=abc&zoom=1',
    });

    const smallThumbnailPayload = {
      items: [
        {
          volumeInfo: {
            title: 'A Book',
            imageLinks: {
              thumbnail: 'ftp://books.google.com/cover.jpg',
              smallThumbnail: 'http://books.google.com/books/content?id=abc&zoom=5',
            },
          },
        },
      ],
    };
    expect(parseGoogleBooksResponse(smallThumbnailPayload, '0306406152')).toEqual({
      kind: 'match',
      title: 'A Book',
      coverUrl: 'https://books.google.com/books/content?id=abc&zoom=5',
    });
  });

  it('returns a match with only a cover when no other metadata is present', () => {
    const payload = {
      items: [
        {
          volumeInfo: {
            imageLinks: { thumbnail: 'https://books.google.com/books/content?id=abc' },
          },
        },
      ],
    };

    expect(parseGoogleBooksResponse(payload, '0306406152')).toEqual({
      kind: 'match',
      coverUrl: 'https://books.google.com/books/content?id=abc',
    });
  });

  it('joins multiple authors with a comma and trims values', () => {
    const payload = {
      items: [
        {
          volumeInfo: {
            title: '  A Book  ',
            authors: ['  Ada  ', '', 'Grace ', '  '],
          },
        },
      ],
    };

    expect(parseGoogleBooksResponse(payload, '0306406152')).toEqual({
      kind: 'match',
      title: 'A Book',
      author: 'Ada, Grace',
    });
  });

  it('uses the subtitle as the title when the title is missing', () => {
    const payload = {
      items: [{ volumeInfo: { title: '   ', subtitle: 'Only a subtitle' } }],
    };

    expect(parseGoogleBooksResponse(payload, '0306406152')).toEqual({
      kind: 'match',
      title: 'Only a subtitle',
    });
  });

  it('prefers the item whose industry identifiers match the requested ISBN', () => {
    const payload = {
      items: [
        { volumeInfo: { title: 'Wrong item' } },
        {
          volumeInfo: {
            title: 'Matching item',
            industryIdentifiers: [{ type: 'ISBN_13', identifier: '978-0-306-40615-7' }],
          },
        },
      ],
    };

    expect(parseGoogleBooksResponse(payload, ' 9780306406157 ')).toEqual({
      kind: 'match',
      title: 'Matching item',
    });
  });

  it('falls back to the first usable item when no item matches the requested ISBN', () => {
    const payload = {
      items: [
        null,
        { kind: 'books#volume' },
        {
          volumeInfo: {
            title: 'First usable',
            industryIdentifiers: [{ type: 'OTHER', identifier: '0306406152' }],
          },
        },
        { volumeInfo: { title: 'Second usable' } },
      ],
    };

    expect(parseGoogleBooksResponse(payload, '0306406152')).toEqual({
      kind: 'match',
      title: 'First usable',
    });
  });

  it('ignores invalid page counts', () => {
    const pageCounts: unknown[] = [0, -5, 1.5, '901', null];

    for (const pageCount of pageCounts) {
      const payload = { items: [{ volumeInfo: { title: 'A Book', pageCount } }] };
      expect(parseGoogleBooksResponse(payload, '0306406152')).toEqual({
        kind: 'match',
        title: 'A Book',
      });
    }

    const missing = { items: [{ volumeInfo: { title: 'A Book' } }] };
    expect(parseGoogleBooksResponse(missing, '0306406152')).toEqual({
      kind: 'match',
      title: 'A Book',
    });
  });

  it('returns no-match when there are no items and no positive totalItems', () => {
    const noMatchPayloads: unknown[] = [
      { totalItems: 0, items: [] },
      { items: [] },
      { totalItems: 0 },
      {},
    ];

    for (const payload of noMatchPayloads) {
      expect(parseGoogleBooksResponse(payload, '0306406152')).toEqual({ kind: 'no-match' });
    }
  });

  it('returns invalid-response for malformed payloads and inconsistent empty results', () => {
    const invalidPayloads: unknown[] = [
      undefined,
      null,
      'not a record',
      42,
      [],
      { items: {} },
      { items: 'none' },
      { totalItems: 1, items: [] },
      { totalItems: 2 },
      { totalItems: 7, items: [null, 'not an item', { volumeInfo: [] }] },
    ];

    for (const payload of invalidPayloads) {
      expect(parseGoogleBooksResponse(payload, '0306406152')).toEqual({
        kind: 'invalid-response',
      });
    }
  });

  it('returns invalid-response when the chosen item has no usable metadata', () => {
    const payload = {
      items: [
        {
          volumeInfo: {
            title: '   ',
            subtitle: '',
            authors: ['', '   '],
            pageCount: 0,
          },
        },
      ],
    };

    expect(parseGoogleBooksResponse(payload, '0306406152')).toEqual({
      kind: 'invalid-response',
    });
  });
});
