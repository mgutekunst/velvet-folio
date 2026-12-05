import {
  Book,
  getProgress,
  validateCoverUrl,
  validatePageValues,
  withReadingDetails,
} from './book';

describe('book domain rules', () => {
  const readingBook: Book = {
    id: 'one',
    title: 'A Book',
    status: 'currently-reading',
    totalPages: 80,
    currentPage: 20,
    createdAt: 1,
  };

  it('computes progress only when both page values are known', () => {
    expect(getProgress(readingBook)).toBe(25);
    expect(getProgress({ ...readingBook, currentPage: undefined })).toBeUndefined();
    expect(getProgress({ ...readingBook, currentPage: 0 })).toBe(0);
  });

  it('validates optional page values and bounds', () => {
    expect(validatePageValues('', '')).toEqual({});
    expect(validatePageValues('0', '80')).toEqual({ currentPage: 0, totalPages: 80 });
    expect(validatePageValues('1.5', '80')).toBe('invalid-current');
    expect(validatePageValues('1e2', '200')).toBe('invalid-current');
    expect(validatePageValues('0', '0')).toBe('invalid-total');
    expect(validatePageValues('81', '80')).toBe('current-exceeds-total');
  });

  it('accepts only HTTPS cover links', () => {
    expect(validateCoverUrl('')).toBeUndefined();
    expect(validateCoverUrl('https://covers.example/book.jpg')).toBe(
      'https://covers.example/book.jpg',
    );
    expect(validateCoverUrl('http://covers.example/book.jpg')).toBeNull();
    expect(validateCoverUrl('not a url')).toBeNull();
  });

  it('marks completion, clears its date when leaving Read, and preserves the page', () => {
    const completed = withReadingDetails(
      readingBook,
      { status: 'read', currentPage: 20, totalPages: 80 },
      123,
    );
    expect(completed.completedAt).toBe(123);
    expect(completed.currentPage).toBe(80);

    const restarted = withReadingDetails(completed, {
      status: 'currently-reading',
      currentPage: completed.currentPage,
      totalPages: completed.totalPages,
    });
    expect(restarted.completedAt).toBeUndefined();
    expect(restarted.currentPage).toBe(80);
  });

  it('fills in the known page count when completing a book', () => {
    const completed = withReadingDetails(readingBook, {
      status: 'read',
      currentPage: 20,
      totalPages: 80,
    });

    expect(completed.currentPage).toBe(80);
    expect(completed.completedAt).toBeDefined();
  });
});
