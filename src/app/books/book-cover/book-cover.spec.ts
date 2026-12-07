import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BookCover } from './book-cover';

describe('BookCover', () => {
  const originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
  const originalRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
  let createdUrls: string[];
  let revokedUrls: string[];

  beforeEach(async () => {
    createdUrls = [];
    revokedUrls = [];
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
    await fixture.whenStable();
    fixture.detectChanges();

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
});
