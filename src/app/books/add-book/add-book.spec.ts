import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { afterEach, vi } from 'vitest';
import { Book } from '../book';
import { BookLookupResult, BookLookupService } from '../book-lookup.service';
import { IsbnBarcodeScanner } from '../isbn-barcode-scanner';
import { LocalBookRepository } from '../local-book-repository';
import { AddBook } from './add-book';

@Component({ template: '' })
class LibraryRouteStub {}

describe('AddBook', () => {
  const originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
  let savedBooks: Book[];
  let repository: { getAll: () => Promise<Book[]>; put: (book: Book) => Promise<void> };
  let compressedPhoto: Blob;

  beforeEach(async () => {
    savedBooks = [];
    compressedPhoto = new Blob(['jpeg data'], { type: 'image/jpeg' });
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
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:cover-preview'),
    });
    repository = {
      getAll: async () => savedBooks,
      put: async (book) => {
        savedBooks = [...savedBooks, book];
      },
    };

    await TestBed.configureTestingModule({
      imports: [
        AddBook,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              app: { title: 'Velvet Folio' },
              common: { cancel: 'Cancel', saving: 'Saving…', confirmDiscard: 'Discard changes?' },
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
              books: {
                backToLibrary: 'Back to library',
                fields: {
                  title: 'Title *',
                  author: 'Author',
                  isbn: 'ISBN (optional)',
                  coverUrl: 'Cover URL',
                  coverHelp: 'Online only',
                  coverPhoto: 'Take or choose a cover photo',
                  replaceCoverPhoto: 'Retake or choose another',
                  coverPhotoHelp: 'Stored on this device',
                  coverPhotoCompressing: 'Preparing photo…',
                  removeCoverPhoto: 'Remove photo',
                  status: 'Reading state',
                  currentPage: 'Current page',
                  totalPages: 'Total pages',
                },
                add: { title: 'Add a book', subtitle: 'Add a book.', submit: 'Add to library' },
                lookup: {
                  help: 'Enter an ISBN.',
                  button: 'Look up details',
                  loading: 'Looking up…',
                  invalidIsbn: 'Enter a valid ISBN.',
                  noMatch: 'No match.',
                  requestFailure: 'Lookup failed. You can still save manually.',
                  match: 'Book found.',
                },
                scan: {
                  button: 'Scan barcode',
                  instructions: 'Point your camera at the ISBN barcode on the back of the book.',
                  cancel: 'Cancel scanning',
                  close: 'Close',
                  errors: {
                    'permission-denied':
                      'Camera access was denied. Allow camera access in your browser settings, or enter the ISBN manually.',
                    'camera-unavailable':
                      'No usable camera was found. You can enter the ISBN manually.',
                    unsupported:
                      'This browser cannot scan barcodes. You can enter the ISBN manually.',
                    failed:
                      'The barcode could not be scanned. Try again or enter the ISBN manually.',
                  },
                },
                status: {
                  'want-to-read': 'Want to read',
                  'currently-reading': 'Currently reading',
                  read: 'Read',
                },
                progressHint: {
                  missingTotal: 'Add total pages',
                  missingCurrent: 'Add current page',
                },
                validation: {
                  emptyTitle: 'Enter a book title.',
                  titleTooLong: 'Title too long.',
                  authorTooLong: 'Author too long.',
                  isbn: 'Enter a valid ISBN-10 or ISBN-13.',
                  'invalid-total': 'Total pages must be a whole number greater than zero.',
                  'invalid-current': 'Current page must be a whole number zero or greater.',
                  'current-exceeds-total': 'Current page cannot exceed total pages.',
                  coverUrl: 'Enter a valid HTTPS image URL.',
                  status: 'Choose a reading state.',
                },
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
            de: {
              app: { title: 'Velvet Folio' },
              common: {
                cancel: 'Abbrechen',
                saving: 'Speichert…',
                confirmDiscard: 'Änderungen verwerfen?',
              },
              navigation: {
                skipLink: 'Überspringen',
                homeLabel: 'Start',
                brandline: 'Leseecke',
                addBook: 'Buch hinzufügen',
                label: 'Navigation',
                home: 'Start',
                library: 'Bibliothek',
                add: 'Hinzufügen',
              },
              books: {
                backToLibrary: 'Zurück',
                fields: {
                  title: 'Titel *',
                  author: 'Autor:in',
                  isbn: 'ISBN (optional)',
                  coverUrl: 'Cover-URL',
                  coverHelp: 'Nur online',
                  coverPhoto: 'Coverfoto aufnehmen oder auswählen',
                  replaceCoverPhoto: 'Erneut aufnehmen oder anderes Foto auswählen',
                  coverPhotoHelp: 'Auf diesem Gerät gespeichert',
                  coverPhotoCompressing: 'Foto wird vorbereitet …',
                  removeCoverPhoto: 'Foto entfernen',
                  status: 'Lesestatus',
                  currentPage: 'Aktuelle Seite',
                  totalPages: 'Seitenzahl',
                },
                add: {
                  title: 'Buch hinzufügen',
                  subtitle: 'Buch hinzufügen.',
                  submit: 'Hinzufügen',
                },
                lookup: {
                  help: 'Gib eine ISBN ein.',
                  button: 'Details suchen',
                  loading: 'Suche läuft…',
                  invalidIsbn: 'Gib eine gültige ISBN ein.',
                  noMatch: 'Kein Treffer.',
                  requestFailure: 'Suche fehlgeschlagen. Du kannst manuell speichern.',
                  match: 'Buch gefunden.',
                },
                scan: {
                  button: 'Barcode scannen',
                  instructions: 'Richte die Kamera auf den ISBN-Barcode auf der Buchrückseite.',
                  cancel: 'Scannen abbrechen',
                  close: 'Schließen',
                  errors: {
                    'permission-denied':
                      'Der Kamerazugriff wurde verweigert. Erlaube den Kamerazugriff in deinen Browsereinstellungen oder gib die ISBN manuell ein.',
                    'camera-unavailable':
                      'Keine nutzbare Kamera gefunden. Du kannst die ISBN manuell eingeben.',
                    unsupported:
                      'Dieser Browser kann keine Barcodes scannen. Du kannst die ISBN manuell eingeben.',
                    failed:
                      'Der Barcode konnte nicht gescannt werden. Versuche es erneut oder gib die ISBN manuell ein.',
                  },
                },
                status: {
                  'want-to-read': 'Möchte ich lesen',
                  'currently-reading': 'Lese ich gerade',
                  read: 'Gelesen',
                },
                progressHint: {
                  missingTotal: 'Seitenzahl ergänzen',
                  missingCurrent: 'Aktuelle Seite ergänzen',
                },
                validation: {
                  emptyTitle: 'Gib einen Buchtitel ein.',
                  titleTooLong: 'Titel zu lang.',
                  authorTooLong: 'Autor:in zu lang.',
                  isbn: 'Gib eine gültige ISBN-10 oder ISBN-13 ein.',
                  'invalid-total': 'Ungültige Seitenzahl.',
                  'invalid-current': 'Ungültige aktuelle Seite.',
                  'current-exceeds-total': 'Aktuelle Seite ist zu hoch.',
                  coverUrl: 'Ungültige HTTPS-Bild-URL.',
                  status: 'Wähle einen Lesestatus.',
                },
                errors: {
                  load: 'Laden fehlgeschlagen',
                  save: 'Speichern fehlgeschlagen',
                  retry: 'Erneut versuchen',
                  coverImage: {
                    'invalid-image': 'Ungültiges Foto',
                    unsupported: 'Foto kann nicht vorbereitet werden',
                    'too-large': 'Foto ist zu groß',
                  },
                },
              },
            },
          },
          translocoConfig: { availableLangs: ['de', 'en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([{ path: 'library', component: LibraryRouteStub }]),
        { provide: LocalBookRepository, useValue: repository },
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
  });

  async function createFixture() {
    const fixture = TestBed.createComponent(AddBook);
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture;
  }

  function setInput(fixture: ComponentFixture<AddBook>, selector: string, value: string) {
    const input = fixture.nativeElement.querySelector(selector) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  async function selectPhoto(fixture: ComponentFixture<AddBook>, file: File) {
    const input = fixture.nativeElement.querySelector('#book-cover-image') as HTMLInputElement;
    expect(input.accept).toBe('image/*');
    expect(input.getAttribute('capture')).toBe('environment');
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('saves an explicitly entered book and optional HTTPS cover', async () => {
    const fixture = await createFixture();
    const lookup = vi.spyOn(TestBed.inject(BookLookupService), 'lookup');
    setInput(fixture, '#book-title', '  A New Book  ');
    setInput(fixture, '#book-author', 'A. Writer');
    setInput(fixture, '#book-isbn', ' 978-0-306-40615-7 ');
    setInput(fixture, '#book-cover-url', 'https://covers.example/book.jpg');
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    await fixture.whenStable();

    expect(savedBooks).toHaveLength(1);
    expect(savedBooks[0].title).toBe('A New Book');
    expect(savedBooks[0].author).toBe('A. Writer');
    expect(savedBooks[0].isbn).toBe('9780306406157');
    expect(savedBooks[0].coverUrl).toBe('https://covers.example/book.jpg');
    expect(savedBooks[0].status).toBe('want-to-read');
    expect(lookup).not.toHaveBeenCalled();
  });

  it('does not save an invalid ISBN without lookup and shows validation feedback', async () => {
    const fixture = await createFixture();
    setInput(fixture, '#book-title', 'A New Book');
    setInput(fixture, '#book-isbn', '0306406153');

    fixture.nativeElement.querySelector('button[type="submit"]').click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(savedBooks).toHaveLength(0);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Enter a valid ISBN-10 or ISBN-13.',
    );
    expect(
      (fixture.nativeElement.querySelector('#book-isbn') as HTMLInputElement).getAttribute(
        'aria-invalid',
      ),
    ).toBe('true');
  });

  it('looks up only on request and keeps suggestions editable', async () => {
    const fixture = await createFixture();
    let finishLookup!: (result: BookLookupResult) => void;
    const lookup = vi.spyOn(TestBed.inject(BookLookupService), 'lookup').mockImplementation(
      () =>
        new Promise((resolve) => {
          finishLookup = resolve;
        }),
    );

    setInput(fixture, '#book-isbn', '978-0-306-40615-7');
    expect(lookup).not.toHaveBeenCalled();

    fixture.nativeElement.querySelector('#book-isbn-lookup').click();
    expect(lookup).toHaveBeenCalledOnce();
    expect(lookup).toHaveBeenCalledWith('978-0-306-40615-7');

    setInput(fixture, '#book-title', 'My chosen title');
    finishLookup({
      kind: 'match',
      title: 'Suggested title',
      author: 'A. Writer',
      totalPages: 240,
      coverUrl: 'https://books.google.com/books/content?id=abc',
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect((fixture.nativeElement.querySelector('#book-title') as HTMLInputElement).value).toBe(
      'My chosen title',
    );
    expect((fixture.nativeElement.querySelector('#book-author') as HTMLInputElement).value).toBe(
      'A. Writer',
    );
    expect(
      (fixture.nativeElement.querySelector('#book-total-pages') as HTMLInputElement).value,
    ).toBe('240');
    expect((fixture.nativeElement.querySelector('#book-cover-url') as HTMLInputElement).value).toBe(
      'https://books.google.com/books/content?id=abc',
    );

    setInput(fixture, '#book-author', 'My chosen author');
    expect((fixture.nativeElement.querySelector('#book-author') as HTMLInputElement).value).toBe(
      'My chosen author',
    );
  });

  it('keeps a user-entered cover URL when a lookup suggests a different cover', async () => {
    const fixture = await createFixture();
    let finishLookup!: (result: BookLookupResult) => void;
    vi.spyOn(TestBed.inject(BookLookupService), 'lookup').mockImplementation(
      () =>
        new Promise((resolve) => {
          finishLookup = resolve;
        }),
    );

    setInput(fixture, '#book-isbn', '978-0-306-40615-7');
    setInput(fixture, '#book-cover-url', 'https://covers.example/chosen.jpg');
    fixture.nativeElement.querySelector('#book-isbn-lookup').click();
    finishLookup({
      kind: 'match',
      title: 'Suggested title',
      coverUrl: 'https://books.google.com/books/content?id=abc',
    });
    await fixture.whenStable();
    fixture.detectChanges();

    expect((fixture.nativeElement.querySelector('#book-title') as HTMLInputElement).value).toBe(
      'Suggested title',
    );
    expect((fixture.nativeElement.querySelector('#book-cover-url') as HTMLInputElement).value).toBe(
      'https://covers.example/chosen.jpg',
    );
  });

  it('shows localized feedback for invalid ISBNs without sending a request', async () => {
    const fixture = await createFixture();
    const lookup = vi.spyOn(TestBed.inject(BookLookupService), 'lookup');
    setInput(fixture, '#book-isbn', '0306406153');

    fixture.nativeElement.querySelector('#book-isbn-lookup').click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(lookup).toHaveBeenCalledOnce();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Enter a valid ISBN.');
  });

  it('distinguishes no match from network failure and still allows manual saving', async () => {
    const fixture = await createFixture();
    const lookup = vi
      .spyOn(TestBed.inject(BookLookupService), 'lookup')
      .mockResolvedValueOnce({ kind: 'no-match' })
      .mockResolvedValueOnce({ kind: 'request-failure' });
    setInput(fixture, '#book-isbn', '0306406152');

    fixture.nativeElement.querySelector('#book-isbn-lookup').click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('No match.');

    fixture.nativeElement.querySelector('#book-isbn-lookup').click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Lookup failed. You can still save manually.',
    );

    setInput(fixture, '#book-isbn', '');
    setInput(fixture, '#book-title', 'Saved without lookup');
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    await fixture.whenStable();

    expect(lookup).toHaveBeenCalledTimes(2);
    expect(savedBooks).toHaveLength(1);
    expect(savedBooks[0].title).toBe('Saved without lookup');
    expect(savedBooks[0].isbn).toBeUndefined();
  });

  it('starts ISBN barcode scanning only after the scan button is activated', async () => {
    const fixture = await createFixture();
    let receivedSignal: AbortSignal | undefined;
    const scan = vi
      .spyOn(TestBed.inject(IsbnBarcodeScanner), 'scan')
      .mockImplementation((_video, signal) => {
        receivedSignal = signal;
        return new Promise(() => {});
      });
    const scanButton = fixture.nativeElement.querySelector('#book-isbn-scan') as HTMLButtonElement;

    expect(scanButton).not.toBeNull();
    expect(scanButton.getAttribute('aria-controls')).toBe('book-isbn-scanner');
    expect(fixture.nativeElement.querySelector('app-isbn-scanner')).toBeNull();
    expect(scan).not.toHaveBeenCalled();

    scanButton.click();
    fixture.detectChanges();

    expect(scan).toHaveBeenCalledOnce();
    expect(scanButton.getAttribute('aria-expanded')).toBe('true');
    expect(
      fixture.nativeElement.querySelector('app-isbn-scanner#book-isbn-scanner'),
    ).not.toBeNull();
    expect(
      fixture.nativeElement.querySelector('app-isbn-scanner [role="status"]')?.textContent,
    ).toContain('Point your camera at the ISBN barcode');
    expect(receivedSignal?.aborted).toBe(false);

    scanButton.click();
    fixture.detectChanges();

    expect(receivedSignal?.aborted).toBe(true);
    expect(fixture.nativeElement.querySelector('app-isbn-scanner')).toBeNull();
    expect(scan).toHaveBeenCalledOnce();
  });

  it('populates a scanned ISBN and looks up the book automatically', async () => {
    const fixture = await createFixture();
    vi.spyOn(TestBed.inject(IsbnBarcodeScanner), 'scan').mockResolvedValue({
      kind: 'scanned',
      isbn: '9780306406157',
    });
    const lookup = vi.spyOn(TestBed.inject(BookLookupService), 'lookup').mockResolvedValue({
      kind: 'match',
      title: 'Scanned Title',
      author: 'Scanned Author',
      totalPages: 321,
      coverUrl: 'https://covers.example/scanned.jpg',
    });

    (fixture.nativeElement.querySelector('#book-isbn-scan') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-isbn-scanner')).toBeNull();
    expect((fixture.nativeElement.querySelector('#book-isbn') as HTMLInputElement).value).toBe(
      '9780306406157',
    );
    expect(lookup).toHaveBeenCalledOnce();
    expect(lookup).toHaveBeenCalledWith('9780306406157');
    expect((fixture.nativeElement.querySelector('#book-title') as HTMLInputElement).value).toBe(
      'Scanned Title',
    );
    expect((fixture.nativeElement.querySelector('#book-author') as HTMLInputElement).value).toBe(
      'Scanned Author',
    );
    expect(
      (fixture.nativeElement.querySelector('#book-total-pages') as HTMLInputElement).value,
    ).toBe('321');
    expect((fixture.nativeElement.querySelector('#book-cover-url') as HTMLInputElement).value).toBe(
      'https://covers.example/scanned.jpg',
    );
  });

  it('shows a clear permission error while keeping manual ISBN entry and lookup available', async () => {
    const fixture = await createFixture();
    vi.spyOn(TestBed.inject(IsbnBarcodeScanner), 'scan').mockResolvedValue({
      kind: 'permission-denied',
    });
    const lookup = vi
      .spyOn(TestBed.inject(BookLookupService), 'lookup')
      .mockResolvedValue({ kind: 'no-match' });

    (fixture.nativeElement.querySelector('#book-isbn-scan') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('app-isbn-scanner [role="alert"]')?.textContent,
    ).toContain('Camera access was denied');

    setInput(fixture, '#book-isbn', '9780306406157');
    fixture.nativeElement.querySelector('#book-isbn-lookup').click();
    await fixture.whenStable();

    expect(lookup).toHaveBeenCalledWith('9780306406157');

    const closeButton = [...fixture.nativeElement.querySelectorAll('app-isbn-scanner button')].find(
      (button) => button.textContent?.trim() === 'Close',
    ) as HTMLButtonElement;
    closeButton.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-isbn-scanner')).toBeNull();
  });

  it('aborts scanning on cancel and preserves manual ISBN lookup', async () => {
    const fixture = await createFixture();
    let receivedSignal: AbortSignal | undefined;
    vi.spyOn(TestBed.inject(IsbnBarcodeScanner), 'scan').mockImplementation((_video, signal) => {
      receivedSignal = signal;
      return new Promise((resolve) => {
        signal.addEventListener('abort', () => resolve({ kind: 'cancelled' }), { once: true });
      });
    });
    const lookup = vi
      .spyOn(TestBed.inject(BookLookupService), 'lookup')
      .mockResolvedValue({ kind: 'no-match' });

    (fixture.nativeElement.querySelector('#book-isbn-scan') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(receivedSignal?.aborted).toBe(false);

    const cancelButton = [
      ...fixture.nativeElement.querySelectorAll('app-isbn-scanner button'),
    ].find((button) => button.textContent?.trim() === 'Cancel scanning') as HTMLButtonElement;
    cancelButton.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(receivedSignal?.aborted).toBe(true);
    expect(fixture.nativeElement.querySelector('app-isbn-scanner')).toBeNull();

    setInput(fixture, '#book-isbn', '9780306406157');
    fixture.nativeElement.querySelector('#book-isbn-lookup').click();
    await fixture.whenStable();

    expect(lookup).toHaveBeenCalledWith('9780306406157');
  });

  it('compresses and persists a selected photo as the book cover', async () => {
    const fixture = await createFixture();
    const source = new File(['source pixels'], 'cover.png', { type: 'image/png' });
    setInput(fixture, '#book-title', 'A Photo Book');
    await selectPhoto(fixture, source);

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Retake or choose another',
    );
    expect(fixture.nativeElement.querySelector('app-book-cover img')?.getAttribute('src')).toBe(
      'blob:cover-preview',
    );
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    await fixture.whenStable();

    expect(savedBooks[0].coverImage).toBe(compressedPhoto);
    expect(savedBooks[0].coverImage).not.toBe(source);
  });

  it('keeps form submission available when photo selection is cancelled', async () => {
    const fixture = await createFixture();
    const input = fixture.nativeElement.querySelector('#book-cover-image') as HTMLInputElement;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();

    expect(
      (fixture.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement).disabled,
    ).toBe(false);
    setInput(fixture, '#book-title', 'No Photo Book');
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    await fixture.whenStable();

    expect(savedBooks).toHaveLength(1);
    expect(savedBooks[0]).not.toHaveProperty('coverImage');
  });

  it('removes a selected photo and reveals the HTTPS URL fallback', async () => {
    const fixture = await createFixture();
    setInput(fixture, '#book-title', 'A Photo Book');
    setInput(fixture, '#book-cover-url', 'https://covers.example/book.jpg');
    await selectPhoto(fixture, new File(['pixels'], 'cover.png', { type: 'image/png' }));

    const removeButton = [...fixture.nativeElement.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Remove photo',
    ) as HTMLButtonElement;
    removeButton.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-book-cover img')?.getAttribute('src')).toBe(
      'https://covers.example/book.jpg',
    );
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    await fixture.whenStable();

    expect(savedBooks[0].coverUrl).toBe('https://covers.example/book.jpg');
    expect(savedBooks[0]).not.toHaveProperty('coverImage');
  });

  it('shows a translated compression error and still saves normal fields without the failed photo', async () => {
    const fixture = await createFixture();
    const source = new File(['too much data'], 'cover.png', { type: 'image/png' });
    compressedPhoto = { type: 'image/jpeg', size: 500 * 1024 + 1 } as Blob;
    setInput(fixture, '#book-title', 'A Photo Book');
    await selectPhoto(fixture, source);

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Photo is too large');
    const submit = fixture.nativeElement.querySelector(
      'button[type="submit"]',
    ) as HTMLButtonElement;
    expect(submit.disabled).toBe(false);
    submit.click();
    await fixture.whenStable();

    expect(savedBooks).toHaveLength(1);
    expect(savedBooks[0].title).toBe('A Photo Book');
    expect(savedBooks[0]).not.toHaveProperty('coverImage');
  });

  it('rejects whitespace-only titles and non-HTTPS covers', async () => {
    const fixture = await createFixture();
    setInput(fixture, '#book-title', '   ');
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Enter a book title.');

    setInput(fixture, '#book-title', 'A New Book');
    setInput(fixture, '#book-cover-url', 'http://covers.example/book.jpg');
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Enter a valid HTTPS image URL.',
    );
    expect(savedBooks).toHaveLength(0);
  });

  it('rejects a current page greater than the total before saving', async () => {
    const fixture = await createFixture();
    setInput(fixture, '#book-title', 'A New Book');
    setInput(fixture, '#book-current-page', '251');
    setInput(fixture, '#book-total-pages', '250');
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Current page cannot exceed total pages.',
    );
    expect(savedBooks).toHaveLength(0);
  });

  it('asks before leaving a dirty form and keeps it open when discard is declined', async () => {
    const fixture = await createFixture();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    setInput(fixture, '#book-title', 'Unsaved title');
    const cancel = [...fixture.nativeElement.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Cancel',
    ) as HTMLButtonElement;

    cancel.click();
    await fixture.whenStable();

    expect(confirm).toHaveBeenCalledWith('Discard changes?');
    expect(fixture.nativeElement.querySelector('app-book-form')).not.toBeNull();
    expect(savedBooks).toHaveLength(0);
    confirm.mockRestore();
  });
});
