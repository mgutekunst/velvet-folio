import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BookCoverStore } from '../book-cover-store';
import { BookCover } from './book-cover';

describe('BookCover', () => {
  const originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
  const originalRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
  let createdUrls: string[];
  let revokedUrls: string[];
  let coverStore: {
    userId: ReturnType<typeof signal<string | null>>;
    load: ReturnType<typeof vi.fn>;
    remember: ReturnType<typeof vi.fn>;
    clear: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    createdUrls = [];
    revokedUrls = [];
    coverStore = {
      userId: signal<string | null>('reader-1'),
      load: vi.fn(async () => undefined),
      remember: vi.fn(),
      clear: vi.fn(),
    };
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => {
        const url = `blob:cover-${createdUrls.length + 1}`;
        createdUrls.push(url);
        return url;
      }),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn((url: string) => revokedUrls.push(url)),
    });
    await TestBed.configureTestingModule({
      imports: [
        BookCover,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              books: {
                coverAlt: 'Cover of {{title}}',
                placeholderCover: 'Placeholder cover for {{title}}',
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [{ provide: BookCoverStore, useValue: coverStore }],
    }).compileComponents();
  });

  afterEach(() => {
    if (originalCreateObjectURL) {
      Object.defineProperty(URL, 'createObjectURL', originalCreateObjectURL);
    } else {
      Reflect.deleteProperty(URL, 'createObjectURL');
    }
    if (originalRevokeObjectURL) {
      Object.defineProperty(URL, 'revokeObjectURL', originalRevokeObjectURL);
    } else {
      Reflect.deleteProperty(URL, 'revokeObjectURL');
    }
  });

  it('prefers the stored photo, falls back to the HTTPS URL, and revokes object URLs', async () => {
    const fixture = TestBed.createComponent(BookCover);
    fixture.componentRef.setInput('title', 'A Book');
    fixture.componentRef.setInput('url', 'https://covers.example/book.jpg');
    fixture.componentRef.setInput('image', new Blob(['first'], { type: 'image/jpeg' }));
    fixture.componentRef.setInput('bookId', 'book-1');
    fixture.componentRef.setInput('hasCover', true);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(coverStore.load).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('img')?.getAttribute('src')).toBe('blob:cover-1');
    fixture.nativeElement.querySelector('img').dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img')?.getAttribute('src')).toBe(
      'https://covers.example/book.jpg',
    );

    fixture.componentRef.setInput('image', new Blob(['second'], { type: 'image/jpeg' }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(revokedUrls).toContain('blob:cover-1');
    expect(fixture.nativeElement.querySelector('img')?.getAttribute('src')).toBe('blob:cover-2');
    fixture.destroy();
    expect(revokedUrls).toContain('blob:cover-2');
  });

  it('loads a stored cloud cover lazily, shows it instead of the URL fallback, and revokes it', async () => {
    const remoteImage = new Blob(['remote cover'], { type: 'image/jpeg' });
    coverStore.load.mockResolvedValue(remoteImage);
    const fixture = TestBed.createComponent(BookCover);
    fixture.componentRef.setInput('title', 'A Book');
    fixture.componentRef.setInput('url', 'https://covers.example/book.jpg');
    fixture.componentRef.setInput('bookId', 'book-1');
    fixture.componentRef.setInput('hasCover', true);
    fixture.componentRef.setInput('coverUpdatedAt', 42);

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(coverStore.load).toHaveBeenCalledWith('book-1', 42);
    expect(fixture.nativeElement.querySelector('img')?.getAttribute('src')).toBe('blob:cover-1');
    expect(fixture.nativeElement.querySelector('img')?.getAttribute('src')).not.toBe(
      'https://covers.example/book.jpg',
    );

    fixture.destroy();
    expect(revokedUrls).toContain('blob:cover-1');
  });

  it('falls back to the HTTPS URL when no stored cloud cover is available', async () => {
    coverStore.load.mockResolvedValue(undefined);
    const fixture = TestBed.createComponent(BookCover);
    fixture.componentRef.setInput('title', 'A Book');
    fixture.componentRef.setInput('url', 'https://covers.example/book.jpg');
    fixture.componentRef.setInput('bookId', 'book-1');
    fixture.componentRef.setInput('hasCover', true);

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(coverStore.load).toHaveBeenCalledWith('book-1', undefined);
    expect(fixture.nativeElement.querySelector('img')?.getAttribute('src')).toBe(
      'https://covers.example/book.jpg',
    );
  });

  it('does not load a cloud cover without a book id, cover flag, or signed-in user', async () => {
    coverStore.userId.set(null);
    const fixture = TestBed.createComponent(BookCover);
    fixture.componentRef.setInput('title', 'A Book');
    fixture.componentRef.setInput('hasCover', true);

    fixture.detectChanges();
    await fixture.whenStable();
    expect(coverStore.load).not.toHaveBeenCalled();

    fixture.componentRef.setInput('bookId', 'book-1');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(coverStore.load).not.toHaveBeenCalled();

    coverStore.userId.set('reader-1');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(coverStore.load).toHaveBeenCalledTimes(1);
    expect(coverStore.load).toHaveBeenCalledWith('book-1', undefined);

    coverStore.load.mockClear();
    fixture.componentRef.setInput('hasCover', false);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(coverStore.load).not.toHaveBeenCalled();
  });

  it('ignores a stale cloud load after the book changes', async () => {
    let resolveFirst!: (image: Blob | undefined) => void;
    let resolveSecond!: (image: Blob | undefined) => void;
    const firstImage = new Blob(['first cloud cover'], { type: 'image/jpeg' });
    const secondImage = new Blob(['second cloud cover'], { type: 'image/jpeg' });
    coverStore.load
      .mockImplementationOnce(
        () =>
          new Promise<Blob | undefined>((resolve) => {
            resolveFirst = resolve;
          }),
      )
      .mockImplementationOnce(
        () =>
          new Promise<Blob | undefined>((resolve) => {
            resolveSecond = resolve;
          }),
      );

    const fixture = TestBed.createComponent(BookCover);
    fixture.componentRef.setInput('title', 'A Book');
    fixture.componentRef.setInput('bookId', 'book-1');
    fixture.componentRef.setInput('hasCover', true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(coverStore.load).toHaveBeenCalledTimes(1);

    fixture.componentRef.setInput('bookId', 'book-2');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(coverStore.load).toHaveBeenCalledTimes(2);

    resolveFirst(firstImage);
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img')).toBeNull();

    resolveSecond(secondImage);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('img')?.getAttribute('src')).toBe('blob:cover-1');
  });
});
