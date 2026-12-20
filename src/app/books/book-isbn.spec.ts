import { isValidIsbn, normalizeIsbn } from './book-isbn';

describe('ISBN helpers', () => {
  it.each([
    [' 0-8044 2957-x ', '080442957X'],
    ['978‑0‑306‑40615‑7', '9780306406157'],
  ])('normalizes %s to %s', (input, normalized) => {
    expect(normalizeIsbn(input)).toBe(normalized);
  });

  it.each([
    ['ISBN-10', '0306406152'],
    ['ISBN-10 with X', '0-8044-2957-X'],
    ['ISBN-13', '978-0-306-40615-7'],
  ])('accepts valid %s check digits', (_format, isbn) => {
    expect(isValidIsbn(isbn)).toBe(true);
  });

  it.each([
    ['ISBN-10 with an invalid check digit', '0306406153'],
    ['ISBN-13 with an invalid check digit', '9780306406158'],
    ['an invalid length', '978030640615'],
    ['a non-ISBN EAN-13', '4006381333931'],
    ['invalid characters', 'abcdefghij'],
  ])('rejects %s', (_reason, isbn) => {
    expect(isValidIsbn(isbn)).toBe(false);
  });
});
