import { describe, expect, it } from 'vitest';
import { Book } from './book';
import { fromBookDocument, toBookDocument } from './book-firestore-mapper';

const validData = {
  title: 'A Book',
  status: 'currently-reading',
  createdAt: { toMillis: () => 1000 },
};

describe('book-firestore-mapper', () => {
  describe('toBookDocument', () => {
    it('maps a full book to a Date-based document without local cover bytes', () => {
      const book: Book = {
        id: 'book-1',
        title: 'A Book',
        author: 'A. Writer',
        isbn: '9780306406157',
        coverUrl: 'https://covers.example/book.jpg',
        coverImage: new Blob(['cover']),
        hasCover: true,
        coverUpdatedAt: 4000,
        status: 'read',
        totalPages: 300,
        currentPage: 300,
        createdAt: 1000,
        updatedAt: 2000,
        completedAt: 3000,
      };

      const document = toBookDocument(book, { hasCover: true, coverUpdatedAt: 5000 });

      expect(document).toEqual({
        title: 'A Book',
        author: 'A. Writer',
        isbn: '9780306406157',
        coverUrl: 'https://covers.example/book.jpg',
        status: 'read',
        totalPages: 300,
        currentPage: 300,
        createdAt: new Date(1000),
        updatedAt: new Date(2000),
        completedAt: new Date(3000),
        hasCover: true,
        coverUpdatedAt: new Date(5000),
      });
      expect(document).not.toHaveProperty('coverImage');
      expect(document).not.toHaveProperty('id');
    });

    it('omits empty optional fields and cover metadata when no cover is stored', () => {
      const book: Book = {
        id: 'book-1',
        title: 'Minimal',
        author: '',
        isbn: '   ',
        coverUrl: '',
        status: 'want-to-read',
        createdAt: 1,
        hasCover: false,
      };

      expect(toBookDocument(book, { hasCover: false, coverUpdatedAt: 99 })).toEqual({
        title: 'Minimal',
        status: 'want-to-read',
        createdAt: new Date(1),
      });
      expect(toBookDocument(book, { hasCover: true })).toEqual({
        title: 'Minimal',
        status: 'want-to-read',
        createdAt: new Date(1),
        hasCover: true,
      });
    });

    it('round-trips a cloned book without cover bytes', () => {
      const book: Book = {
        id: 'book-1',
        title: 'A Book',
        author: 'A. Writer',
        isbn: '9780306406157',
        coverUrl: 'https://covers.example/book.jpg',
        status: 'read',
        totalPages: 300,
        currentPage: 120,
        createdAt: 1000,
        updatedAt: 2000,
        completedAt: 3000,
        hasCover: true,
        coverUpdatedAt: 4000,
      };

      const document = toBookDocument(book, {
        hasCover: true,
        coverUpdatedAt: book.coverUpdatedAt,
      });

      expect(fromBookDocument(book.id, document)).toEqual(book);
    });
  });

  describe('fromBookDocument', () => {
    it('parses Timestamp-like and Date timestamp values without cover bytes', () => {
      const book = fromBookDocument('book-1', {
        title: 'A Book',
        author: 'A. Writer',
        isbn: '9780306406157',
        coverUrl: 'https://covers.example/book.jpg',
        status: 'read',
        totalPages: 300,
        currentPage: 120,
        createdAt: { toMillis: () => 1000 },
        updatedAt: new Date(2000),
        completedAt: { toMillis: () => 3000 },
        hasCover: true,
        coverUpdatedAt: { toMillis: () => 4000 },
        coverImage: 'not-a-blob',
        unknownField: 'ignored',
      });

      expect(book).toEqual({
        id: 'book-1',
        title: 'A Book',
        author: 'A. Writer',
        isbn: '9780306406157',
        coverUrl: 'https://covers.example/book.jpg',
        status: 'read',
        totalPages: 300,
        currentPage: 120,
        createdAt: 1000,
        updatedAt: 2000,
        completedAt: 3000,
        hasCover: true,
        coverUpdatedAt: 4000,
      });
      expect(book).not.toHaveProperty('coverImage');
      expect(book).not.toHaveProperty('unknownField');
    });

    const invalidDocuments: Array<[string, unknown]> = [
      ['null data', null],
      ['undefined data', undefined],
      ['string data', 'book'],
      ['array data', []],
      ['missing title', { status: 'read', createdAt: { toMillis: () => 1000 } }],
      ['empty title', { ...validData, title: '' }],
      ['whitespace title', { ...validData, title: '   ' }],
      ['non-string title', { ...validData, title: 42 }],
      ['missing status', { title: 'A Book', createdAt: { toMillis: () => 1000 } }],
      ['unknown status', { ...validData, status: 'paused' }],
      ['non-string status', { ...validData, status: 2 }],
      ['missing createdAt', { title: 'A Book', status: 'read' }],
      ['numeric createdAt', { ...validData, createdAt: 1000 }],
      ['NaN createdAt', { ...validData, createdAt: new Date(Number.NaN) }],
      ['NaN Timestamp createdAt', { ...validData, createdAt: { toMillis: () => Number.NaN } }],
      [
        'throwing Timestamp createdAt',
        {
          ...validData,
          createdAt: {
            toMillis: () => {
              throw new Error('invalid timestamp');
            },
          },
        },
      ],
    ];

    it.each(invalidDocuments)('rejects malformed data: %s', (_label, data) => {
      expect(fromBookDocument('book-1', data)).toBeNull();
    });

    it('drops optional fields with invalid values without rejecting the book', () => {
      const book = fromBookDocument('book-1', {
        ...validData,
        author: 42,
        isbn: '',
        coverUrl: null,
        totalPages: 0,
        currentPage: -1,
        updatedAt: { toMillis: () => Number.NaN },
        completedAt: 'yesterday',
        hasCover: 'yes',
        coverUpdatedAt: {
          toMillis: () => {
            throw new Error('invalid timestamp');
          },
        },
      });

      expect(book).toEqual({
        id: 'book-1',
        title: 'A Book',
        status: 'currently-reading',
        createdAt: 1000,
      });
    });

    it('keeps valid optional page counts and drops a current page above the total', () => {
      const atStart = fromBookDocument('book-1', {
        ...validData,
        totalPages: 200,
        currentPage: 0,
      });
      expect(atStart).toMatchObject({ totalPages: 200, currentPage: 0 });

      const beyondTotal = fromBookDocument('book-1', {
        ...validData,
        totalPages: 200,
        currentPage: 250,
      });
      expect(beyondTotal).toMatchObject({ totalPages: 200 });
      expect(beyondTotal).not.toHaveProperty('currentPage');

      const fractional = fromBookDocument('book-1', {
        ...validData,
        totalPages: 200.5,
        currentPage: 10.5,
      });
      expect(fractional).not.toHaveProperty('totalPages');
      expect(fractional).not.toHaveProperty('currentPage');
    });

    it('keeps hasCover only when it is true', () => {
      const missing = fromBookDocument('book-1', validData);
      expect(missing).not.toHaveProperty('hasCover');

      const falseValue = fromBookDocument('book-1', { ...validData, hasCover: false });
      expect(falseValue).not.toHaveProperty('hasCover');

      const stringValue = fromBookDocument('book-1', { ...validData, hasCover: 'true' });
      expect(stringValue).not.toHaveProperty('hasCover');

      const covered = fromBookDocument('book-1', {
        ...validData,
        hasCover: true,
        coverUpdatedAt: { toMillis: () => 5000 },
      });
      expect(covered).toMatchObject({ hasCover: true, coverUpdatedAt: 5000 });

      const invalidCoverTime = fromBookDocument('book-1', {
        ...validData,
        hasCover: true,
        coverUpdatedAt: 'later',
      });
      expect(invalidCoverTime).toMatchObject({ hasCover: true });
      expect(invalidCoverTime).not.toHaveProperty('coverUpdatedAt');
    });
  });
});
