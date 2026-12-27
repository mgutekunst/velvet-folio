import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { afterEach, beforeEach, vi } from 'vitest';
import { Book } from '../book';
import { BookCoverStore } from '../book-cover-store';
import { LocalBookRepository } from '../local-book-repository';
import { UpdateReading } from './update-reading';

@Component({ template: '' })
class LibraryRouteStub {}

describe('UpdateReading', () => {
  const originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
  const originalRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
  let savedBook: Book;
  let putCalls: number;
  let compressedPhoto: Blob;
  let coverStore: {
    userId: ReturnType<typeof signal<string | null>>;
    load: ReturnType<typeof vi.fn>;
    remember: ReturnType<typeof vi.fn>;
    clear: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    putCalls = 0;
    compressedPhoto = new Blob(['jpeg data'], { type: 'image/jpeg' });
    coverStore = {
      userId: signal<string | null>('reader-1'),
      load: vi.fn(async () => new Blob(['cloud cover'], { type: 'image/jpeg' })),
      remember: vi.fn(),
      clear: vi.fn(),
    };
    const bitmap = {
      width: 1200,
      height: 1800,
      close: vi.fn(),
    } as unknown as ImageBitmap;
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => bitmap),
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      this: HTMLCanvasElement,
      callback,
      type,
    ) {
      callback(type === 'image/jpeg' ? compressedPhoto : null);
    });
    savedBook = {
      id: 'book',
      title: 'A Book',
      isbn: '0-8044-2957-X',
      status: 'currently-reading',
      currentPage: 10,
      totalPages: 300,
      createdAt: 1,
      coverImage: new Blob(['stored image'], { type: 'image/jpeg' }),
    };
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:cover-preview'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });

    await TestBed.configureTestingModule({
      imports: [
        UpdateReading,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              navigation: {
                skipLink: 'Skip',
                homeLabel: 'Home',
                brandline: 'Reading corner',
                addBook: 'Add book',
                label: 'Navigation',
                home: 'Home',
                library: 'Library',
                add: 'Add',
              },
              common: { confirmDiscard: 'Discard changes?' },
              books: {
                backToLibrary: 'Back to library',
                fields: {
                  title: 'Title',
                  author: 'Author',
                  isbn: 'ISBN',
                  coverUrl: 'Cover URL',
                  coverHelp: 'Online only',
                  coverPhoto: 'Take or choose a cover photo',
                  replaceCoverPhoto: 'Retake or choose another',
                  coverPhotoHelp: 'Stored on this device',
                  coverPhotoCompressing: 'Preparing photo…',
                  removeCoverPhoto: 'Remove photo',
                  status: 'Reading state',
                  currentPage: 'Current page',
                  totalPages: 'Pages',
                  currentPageReadHelp:
                    'Read means this book is complete. Its current page follows total pages. Switch to Currently reading to change it.',
                },
                status: {
                  'want-to-read': 'Want to read',
                  'currently-reading': 'Currently reading',
                  read: 'Read',
                },
                validation: {
                  'invalid-current': 'Current page must be a whole number zero or greater.',
                  'current-exceeds-total': 'Current page cannot exceed total pages.',
                },
                update: { title: 'Update reading', submit: 'Save changes' },
                lookup: {
                  help: 'Enter an ISBN.',
                  button: 'Look up details',
                  loading: 'Looking up…',
                  invalidIsbn: 'Enter a valid ISBN.',
                  noMatch: 'No match.',
                  requestFailure: 'Lookup failed. You can still save manually.',
                  match: 'Book found.',
                },
                edit: {
                  title: 'Edit book details',
                  subtitle: 'Edit the book.',
                  submit: 'Save changes',
                },
                progressHint: { missingTotal: 'Add pages', missingCurrent: 'Add current page' },
                errors: {
                  load: 'Load failed',
                  save: 'Save failed',
                  retry: 'Try again',
                  coverImage: {
                    'invalid-image': 'Invalid photo',
                    unsupported: 'Cannot prepare photo',
                    'too-large': 'Photo is too large',
                  },
                },
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter(
          [
            {
              path: 'books/:id/reading',
              component: UpdateReading,
              data: { formMode: 'reading' },
            },
            { path: 'books/:id/edit', component: UpdateReading, data: { formMode: 'edit' } },
            { path: 'library', component: LibraryRouteStub },
          ],
          withComponentInputBinding(),
        ),
        { provide: BookCoverStore, useValue: coverStore },
        {
          provide: LocalBookRepository,
          useValue: {
            getAll: async () => [savedBook],
            put: async (book: Book) => {
              putCalls += 1;
              savedBook = book;
            },
          },
        },
      ],
    }).compileComponents();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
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

  it('binds the route parameter to the component id input', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/books/book/reading', UpdateReading);

    expect(component.id()).toBe('book');
    expect(component.formMode()).toBe('reading');
  });

  it('uses the edit route to save changed book details', async () => {
    const storedImage = savedBook.coverImage;
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/books/book/edit', UpdateReading);
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    expect(component.formMode()).toBe('edit');
    const setInput = (selector: string, value: string) => {
      const input = harness.routeNativeElement?.querySelector(selector) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      harness.fixture.detectChanges();
    };
    const status = harness.routeNativeElement?.querySelector('#book-status') as HTMLSelectElement;
    status.value = 'want-to-read';
    status.dispatchEvent(new Event('input'));
    status.dispatchEvent(new Event('change'));
    harness.fixture.detectChanges();
    setInput('#book-title', '  Revised title  ');
    setInput('#book-author', 'New author');
    setInput('#book-cover-url', 'https://covers.example/revised.jpg');
    setInput('#book-current-page', '45');
    setInput('#book-total-pages', '400');
    harness.routeNativeElement?.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
    await harness.fixture.whenStable();

    expect(savedBook.title).toBe('Revised title');
    expect(savedBook.author).toBe('New author');
    expect(savedBook.isbn).toBe('080442957X');
    expect(savedBook.coverUrl).toBe('https://covers.example/revised.jpg');
    expect(savedBook.status).toBe('want-to-read');
    expect(savedBook.currentPage).toBe(45);
    expect(savedBook.totalPages).toBe(400);
    expect(savedBook.coverImage).toBe(storedImage);
    expect(savedBook.updatedAt).toEqual(expect.any(Number));
    expect(putCalls).toBe(1);
  });

  it('replaces an existing photo with only the compressed candidate', async () => {
    const source = new File(['source pixels'], 'replacement.png', { type: 'image/png' });
    compressedPhoto = new Blob(['replacement jpeg'], { type: 'image/jpeg' });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/books/book/edit', UpdateReading);
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    const imageInput = harness.routeNativeElement?.querySelector(
      '#book-cover-image',
    ) as HTMLInputElement;
    Object.defineProperty(imageInput, 'files', { configurable: true, value: [source] });
    imageInput.dispatchEvent(new Event('change', { bubbles: true }));
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();
    harness.routeNativeElement?.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
    await harness.fixture.whenStable();

    expect(savedBook.coverImage).toBe(compressedPhoto);
    expect(savedBook.coverImage).not.toBe(source);
  });

  it('clears the optional ISBN when it is removed while editing', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/books/book/edit', UpdateReading);
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    const isbn = harness.routeNativeElement?.querySelector('#book-isbn') as HTMLInputElement;
    isbn.value = '';
    isbn.dispatchEvent(new Event('input'));
    harness.fixture.detectChanges();
    harness.routeNativeElement?.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
    await harness.fixture.whenStable();

    expect(savedBook.isbn).toBeUndefined();
    expect(putCalls).toBe(1);
  });

  it('removes an existing photo so the HTTPS URL is used instead', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/books/book/edit', UpdateReading);
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    const setInput = (selector: string, value: string) => {
      const input = harness.routeNativeElement?.querySelector(selector) as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      harness.fixture.detectChanges();
    };
    setInput('#book-cover-url', 'https://covers.example/fallback.jpg');
    const removeButton = [...(harness.routeNativeElement?.querySelectorAll('button') ?? [])].find(
      (button) => button.textContent?.trim() === 'Remove photo',
    ) as HTMLButtonElement;
    removeButton.click();
    harness.fixture.detectChanges();

    expect(
      harness.routeNativeElement?.querySelector('app-book-cover img')?.getAttribute('src'),
    ).toBe('https://covers.example/fallback.jpg');
    harness.routeNativeElement?.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
    await harness.fixture.whenStable();

    expect(savedBook.coverUrl).toBe('https://covers.example/fallback.jpg');
    expect(savedBook).not.toHaveProperty('coverImage');
  });

  it('clears cloud cover metadata when the photo is removed', async () => {
    savedBook = { ...savedBook, hasCover: true, coverUpdatedAt: 42 };
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/books/book/edit', UpdateReading);
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    const removeButton = [...(harness.routeNativeElement?.querySelectorAll('button') ?? [])].find(
      (button) => button.textContent?.trim() === 'Remove photo',
    ) as HTMLButtonElement;
    removeButton.click();
    harness.fixture.detectChanges();
    harness.routeNativeElement?.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
    await harness.fixture.whenStable();

    expect(savedBook).not.toHaveProperty('coverImage');
    expect(savedBook).not.toHaveProperty('hasCover');
    expect(savedBook).not.toHaveProperty('coverUpdatedAt');
  });

  it('lazily displays a stored cloud cover without a local image and clears its metadata on removal', async () => {
    const { coverImage: _storedImage, ...withoutImage } = savedBook;
    savedBook = { ...withoutImage, hasCover: true, coverUpdatedAt: 42 };
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/books/book/edit', UpdateReading);
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    expect(coverStore.load).toHaveBeenCalledWith('book', 42);
    expect(
      harness.routeNativeElement?.querySelector('app-book-cover img')?.getAttribute('src'),
    ).toBe('blob:cover-preview');
    expect(harness.routeNativeElement?.textContent).toContain('Retake or choose another');

    const removeButton = [...(harness.routeNativeElement?.querySelectorAll('button') ?? [])].find(
      (button) => button.textContent?.trim() === 'Remove photo',
    ) as HTMLButtonElement;
    expect(removeButton).toBeTruthy();
    removeButton.click();
    harness.fixture.detectChanges();
    expect(harness.routeNativeElement?.querySelector('app-book-cover')).toBeNull();

    harness.routeNativeElement?.querySelector<HTMLButtonElement>('button[type="submit"]')?.click();
    await harness.fixture.whenStable();

    expect(putCalls).toBe(1);
    expect(savedBook).not.toHaveProperty('coverImage');
    expect(savedBook).not.toHaveProperty('hasCover');
    expect(savedBook).not.toHaveProperty('coverUpdatedAt');
  });

  it('keeps a stored cloud cover hidden behind the URL fallback when removed', async () => {
    const { coverImage: _storedImage, ...withoutImage } = savedBook;
    savedBook = {
      ...withoutImage,
      coverUrl: 'https://covers.example/fallback.jpg',
      hasCover: true,
      coverUpdatedAt: 42,
    };
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/books/book/edit', UpdateReading);
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();
    await harness.fixture.whenStable();
    harness.fixture.detectChanges();

    const removeButton = [...(harness.routeNativeElement?.querySelectorAll('button') ?? [])].find(
      (button) => button.textContent?.trim() === 'Remove photo',
    ) as HTMLButtonElement;
    removeButton.click();
    harness.fixture.detectChanges();

    expect(
      harness.routeNativeElement?.querySelector('app-book-cover img')?.getAttribute('src'),
    ).toBe('https://covers.example/fallback.jpg');
    expect(harness.routeNativeElement?.textContent).toContain('Take or choose a cover photo');
  });

  it('hydrates signal fields and saves updated reading progress', async () => {
    const storedImage = savedBook.coverImage;
    const fixture = TestBed.createComponent(UpdateReading);
    fixture.componentRef.setInput('id', 'book');
    await fixture.whenStable();
    fixture.detectChanges();

    const pageInput = fixture.nativeElement.querySelector(
      '#reading-current-page',
    ) as HTMLInputElement;
    const status = fixture.nativeElement.querySelector('#reading-status') as HTMLSelectElement;
    expect(pageInput.value).toBe('10');
    expect(fixture.nativeElement.querySelector('#reading-isbn')).toBeNull();
    expect(fixture.nativeElement.querySelector('#reading-isbn-lookup')).toBeNull();

    status.value = 'read';
    status.dispatchEvent(new Event('input'));
    status.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(pageInput.value).toBe('300');
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    await fixture.whenStable();

    expect(savedBook.currentPage).toBe(300);
    expect(savedBook.status).toBe('read');
    expect(savedBook.coverImage).toBe(storedImage);
    expect(savedBook.updatedAt).toEqual(expect.any(Number));
  });

  it('locks a completed page until the book is switched to Currently reading', async () => {
    savedBook = { ...savedBook, status: 'read', currentPage: 10 };
    const fixture = TestBed.createComponent(UpdateReading);
    fixture.componentRef.setInput('id', 'book');
    await fixture.whenStable();
    fixture.detectChanges();

    const currentPage = fixture.nativeElement.querySelector(
      '#reading-current-page',
    ) as HTMLInputElement;
    const totalPages = fixture.nativeElement.querySelector(
      '#reading-total-pages',
    ) as HTMLInputElement;
    const status = fixture.nativeElement.querySelector('#reading-status') as HTMLSelectElement;
    const helper = fixture.nativeElement.querySelector(
      '#reading-current-page-help',
    ) as HTMLSpanElement;

    expect(currentPage.disabled).toBe(true);
    expect(currentPage.value).toBe('300');
    expect(currentPage.getAttribute('aria-describedby')).toBe('reading-current-page-help');
    expect(helper.textContent).toContain('Switch to Currently reading to change it.');
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'Current page cannot exceed total pages.',
    );

    totalPages.value = '350';
    totalPages.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(currentPage.value).toBe('350');

    status.value = 'currently-reading';
    status.dispatchEvent(new Event('input'));
    status.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(currentPage.disabled).toBe(false);
    currentPage.value = '245';
    currentPage.dispatchEvent(new Event('input'));
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    await fixture.whenStable();

    expect(savedBook.status).toBe('currently-reading');
    expect(savedBook.currentPage).toBe(245);
    expect(savedBook.totalPages).toBe(350);
    expect(putCalls).toBe(1);
  });

  it('does not validate the disabled current page when a Read book has no page count', async () => {
    savedBook = { ...savedBook, status: 'read', currentPage: 1.5, totalPages: undefined };
    const fixture = TestBed.createComponent(UpdateReading);
    fixture.componentRef.setInput('id', 'book');
    await fixture.whenStable();
    fixture.detectChanges();

    fixture.nativeElement.querySelector('button[type="submit"]').click();
    await fixture.whenStable();

    expect(savedBook.status).toBe('read');
    expect(savedBook.currentPage).toBeUndefined();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain(
      'Current page must be a whole number zero or greater.',
    );
    expect(putCalls).toBe(1);
  });

  it('preserves a known current page when a Read book has no page count', async () => {
    savedBook = { ...savedBook, status: 'read', currentPage: 10, totalPages: undefined };
    const fixture = TestBed.createComponent(UpdateReading);
    fixture.componentRef.setInput('id', 'book');
    await fixture.whenStable();
    fixture.detectChanges();

    fixture.nativeElement.querySelector('button[type="submit"]').click();
    await fixture.whenStable();

    expect(savedBook.currentPage).toBe(10);
    expect(savedBook.totalPages).toBeUndefined();
    expect(putCalls).toBe(1);
  });

  it('shows a live error and blocks saving when current page exceeds total pages', async () => {
    const fixture = TestBed.createComponent(UpdateReading);
    fixture.componentRef.setInput('id', 'book');
    await fixture.whenStable();
    fixture.detectChanges();

    const pageInput = fixture.nativeElement.querySelector(
      '#reading-current-page',
    ) as HTMLInputElement;
    pageInput.value = '301';
    pageInput.dispatchEvent(new Event('input'));
    pageInput.dispatchEvent(new Event('blur'));
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Current page cannot exceed total pages.',
    );
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    await fixture.whenStable();

    expect(savedBook.currentPage).toBe(10);
    expect(putCalls).toBe(0);
  });
});
