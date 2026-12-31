import { describe, expect, it } from 'vitest';
import { safeReturnUrl } from './return-url';

describe('safeReturnUrl', () => {
  it('keeps internal paths, including query strings and fragments', () => {
    expect(safeReturnUrl('/library', '/')).toBe('/library');
    expect(safeReturnUrl('/library?filter=read#top', '/')).toBe('/library?filter=read#top');
    expect(safeReturnUrl('/books/abc/edit', '/')).toBe('/books/abc/edit');
    expect(safeReturnUrl('/account', '/welcome')).toBe('/account');
  });

  it('falls back for empty or external values', () => {
    expect(safeReturnUrl(null, '/')).toBe('/');
    expect(safeReturnUrl(undefined, '/fallback')).toBe('/fallback');
    expect(safeReturnUrl('', '/fallback')).toBe('/fallback');
    expect(safeReturnUrl('library', '/fallback')).toBe('/fallback');
    expect(safeReturnUrl('https://evil.example/library', '/fallback')).toBe('/fallback');
    expect(safeReturnUrl('//evil.example/library', '/fallback')).toBe('/fallback');
    expect(safeReturnUrl('/\\evil.example', '/fallback')).toBe('/fallback');
  });

  it('rejects the welcome page as a return target', () => {
    expect(safeReturnUrl('/welcome', '/fallback')).toBe('/fallback');
    expect(safeReturnUrl('/welcome?returnUrl=/library', '/fallback')).toBe('/fallback');
    expect(safeReturnUrl('/welcome#top', '/fallback')).toBe('/fallback');
    expect(safeReturnUrl('/welcome-guide', '/fallback')).toBe('/welcome-guide');
  });
});
