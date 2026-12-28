import { WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { vi } from 'vitest';
import type { AuthUser } from '../auth/auth-user';
import { AuthService } from '../auth/auth.service';
import { Book } from '../books/book';
import { BookLibrarySnapshot } from '../books/book-repository';
import { CloudBookRepository } from '../books/cloud-book-repository';
import { LocalBookRepository } from '../books/local-book-repository';
import { LocalLibraryLinkService } from '../books/local-library-link.service';
import { Library } from './library';

const signedInReader: AuthUser = {
  uid: 'reader-1',
  email: 'reader@example.com',
  emailVerified: true,
  displayName: 'Reader',
  photoURL: null,
  providerIds: ['password'],
};

describe('Library', () => {
  const books: Book[] = [
    { id: 'one', title: 'Reading book', status: 'currently-reading', createdAt: 1 },
    { id: 'two', title: 'Finished book', status: 'read', createdAt: 2, completedAt: 3 },
    { id: 'three', title: 'Next book', status: 'want-to-read', createdAt: 4 },
  ];
  let persistedBooks: Book[];
  let deletedBookIds: string[];
  let deleteFails: boolean;
  let auth: {
    user: WritableSignal<AuthUser | null | undefined>;
    isSignedIn: WritableSignal<boolean>;
  };
  let cloudRepository: {
    getAll: ReturnType<typeof vi.fn>;
    put: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    watchAll: ReturnType<typeof vi.fn>;
  };
  let linker: {
    shouldOffer: WritableSignal<boolean>;
    localBookCount: WritableSignal<number>;
    linking: WritableSignal<boolean>;
    error: WritableSignal<boolean>;
    linkLocalBooks: ReturnType<typeof vi.fn>;
    dismissOffer: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    persistedBooks = [...books];
    deletedBookIds = [];
    deleteFails = false;
    auth = {
      user: signal<AuthUser | null | undefined>(null),
      isSignedIn: signal(false),
    };
    linker = {
      shouldOffer: signal(false),
      localBookCount: signal(0),
      linking: signal(false),
      error: signal(false),
      linkLocalBooks: vi.fn(async () => true),
      dismissOffer: vi.fn(),
    };
    cloudRepository = {
      getAll: vi.fn(async (): Promise<Book[]> => [...persistedBooks]),
      put: vi.fn(async (): Promise<void> => undefined),
      delete: vi.fn(async (): Promise<void> => undefined),
      watchAll: vi.fn(
        (
          onSnapshot: (snapshot: BookLibrarySnapshot) => void,
          _onError: (error: unknown) => void,
        ) => {
          onSnapshot({
            books: [...persistedBooks],
            fromCache: false,
            hasPendingWrites: false,
          });
          return vi.fn();
        },
      ),
    };
    await TestBed.configureTestingModule({
      imports: [
        Library,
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
              dashboard: { localStorageNotice: 'Stored on this device' },
              library: {
                eyebrow: 'Collection',
                title: 'My library',
                filters: {
                  label: 'Filter by status',
                  all: 'All books',
                  noResults: 'No books here',
                },
                empty: { title: 'Empty', description: 'Add a book' },
                updateReading: 'Update reading',
                editBook: 'Edit book',
                delete: {
                  buttonLabel: 'Delete book',
                  title: 'Remove this book?',
                  confirmation: 'Are you sure you want to remove “{{title}}” from your library?',
                  cancel: 'Cancel',
                  confirm: 'Yes, remove',
                  deleting: 'Removing…',
                },
              },
              books: {
                status: {
                  'want-to-read': 'Want to read',
                  'currently-reading': 'Currently reading',
                  read: 'Read',
                },
                coverAlt: 'Cover of {{title}}',
                placeholderCover: 'Placeholder {{title}}',
                progress: { summary: 'Page {{current}} of {{total}}', label: 'Progress {{title}}' },
                errors: {
                  load: 'Load failed',
                  delete: 'This book could not be removed. Please try again.',
                  retry: 'Try again',
                },
                sync: {
                  offline: 'Offline — showing saved books. Changes will sync when you reconnect.',
                  pending: 'Syncing changes…',
                  synced: 'All changes synced',
                  error: 'Some changes could not be synced. Check your connection and try again.',
                },
                link: {
                  title:
                    '{count, plural, one {# book is saved on this device} other {# books are saved on this device}}',
                  description:
                    'Add them to your account to sync them across your devices. They stay in this browser until the transfer finishes.',
                  add: 'Add to account',
                  adding: 'Adding books…',
                  dismiss: 'Not now',
                  error:
                    'Your local books could not be added. They are still on this device; please try again.',
                },
              },
              common: { loading: 'Loading' },
            },
            de: {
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
              dashboard: { localStorageNotice: 'Lokal gespeichert' },
              library: {
                eyebrow: 'Sammlung',
                title: 'Meine Bibliothek',
                filters: {
                  label: 'Nach Status filtern',
                  all: 'Alle Bücher',
                  noResults: 'Keine Bücher',
                },
                empty: { title: 'Leer', description: 'Buch hinzufügen' },
                updateReading: 'Lesestatus ändern',
                editBook: 'Buch bearbeiten',
                delete: {
                  buttonLabel: 'Buch löschen',
                  title: 'Buch entfernen?',
                  confirmation: 'Möchtest du „{{title}}“ wirklich aus deiner Bibliothek entfernen?',
                  cancel: 'Abbrechen',
                  confirm: 'Ja, löschen',
                  deleting: 'Wird gelöscht …',
                },
              },
              books: {
                status: {
                  'want-to-read': 'Möchte ich lesen',
                  'currently-reading': 'Lese ich gerade',
                  read: 'Gelesen',
                },
                coverAlt: 'Cover von {{title}}',
                placeholderCover: 'Platzhalter {{title}}',
                progress: {
                  summary: 'Seite {{current}} von {{total}}',
                  label: 'Fortschritt {{title}}',
                },
                errors: {
                  load: 'Laden fehlgeschlagen',
                  delete: 'Dieses Buch konnte nicht gelöscht werden. Bitte versuche es erneut.',
                  retry: 'Erneut versuchen',
                },
                sync: {
                  offline: 'Offline – gespeicherte Bücher werden angezeigt.',
                  pending: 'Änderungen werden synchronisiert…',
                  synced: 'Alle Änderungen sind synchronisiert',
                  error: 'Einige Änderungen konnten nicht synchronisiert werden.',
                },
                link: {
                  title:
                    '{count, plural, one {# Buch ist auf diesem Gerät gespeichert} other {# Bücher sind auf diesem Gerät gespeichert}}',
                  description:
                    'Füge sie zu deinem Konto hinzu, um sie über deine Geräte hinweg zu synchronisieren. Sie bleiben in diesem Browser, bis die Übertragung abgeschlossen ist.',
                  add: 'Zum Konto hinzufügen',
                  adding: 'Bücher werden hinzugefügt…',
                  dismiss: 'Nicht jetzt',
                  error:
                    'Deine lokalen Bücher konnten nicht hinzugefügt werden. Sie sind noch auf diesem Gerät; bitte versuche es erneut.',
                },
              },
              common: { loading: 'Lädt' },
            },
          },
          translocoConfig: { availableLangs: ['de', 'en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: auth },
        {
          provide: LocalBookRepository,
          useValue: {
            getAll: async () => [...persistedBooks],
            put: async () => undefined,
            delete: async (id: string) => {
              if (deleteFails) {
                throw new Error('delete failed');
              }
              deletedBookIds.push(id);
              persistedBooks = persistedBooks.filter((book) => book.id !== id);
            },
          },
        },
        { provide: CloudBookRepository, useValue: cloudRepository },
        { provide: LocalLibraryLinkService, useValue: linker },
      ],
    }).compileComponents();
  });

  it('lists books newest first and filters by reading state', async () => {
    const fixture = TestBed.createComponent(Library);
    await fixture.whenStable();
    fixture.detectChanges();

    let compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Next book');
    expect(compiled.querySelectorAll('article')).toHaveLength(3);
    expect(compiled.querySelector('a[href="/books/one/reading"]')).not.toBeNull();
    expect(
      compiled.querySelector('a[aria-label="Edit book"][href="/books/one/edit"]'),
    ).not.toBeNull();
    expect(compiled.querySelector('button[aria-label="Delete book"]')).not.toBeNull();

    const filter = [...compiled.querySelectorAll('button')].find(
      (button) => button.textContent?.trim() === 'Currently reading',
    );
    filter?.click();
    fixture.detectChanges();

    compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelectorAll('article')).toHaveLength(1);
    expect(compiled.textContent).toContain('Reading book');
    expect(compiled.textContent).not.toContain('Finished book');
  });

  it('only removes a book after confirmation', async () => {
    const fixture = TestBed.createComponent(Library);
    await fixture.whenStable();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const dialog = compiled.querySelector('dialog')!;
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => {
      dialog.removeAttribute('open');
      dialog.dispatchEvent(new Event('close'));
    };

    const readingBook = [...compiled.querySelectorAll('article')].find((article) =>
      article.textContent?.includes('Reading book'),
    )!;
    readingBook.querySelector<HTMLButtonElement>('button[aria-label="Delete book"]')!.click();
    fixture.detectChanges();

    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain(
      'Are you sure you want to remove “Reading book” from your library?',
    );
    expect(deletedBookIds).toEqual([]);

    [...dialog.querySelectorAll('button')]
      .find((button) => button.textContent?.trim() === 'Yes, remove')
      ?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(deletedBookIds).toEqual(['one']);
    expect(compiled.querySelectorAll('article')).toHaveLength(2);
    expect(dialog.open).toBe(false);
  });

  it('uses the stored photo in the library card and delete confirmation', async () => {
    const storedImage = new Blob(['stored cover'], { type: 'image/jpeg' });
    persistedBooks = [
      {
        ...books[0],
        coverUrl: 'https://covers.example/fallback.jpg',
        coverImage: storedImage,
      },
    ];
    const originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
    const originalRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      value: vi.fn(() => 'blob:library-cover'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      value: vi.fn(),
    });

    try {
      const fixture = TestBed.createComponent(Library);
      await fixture.whenStable();
      fixture.detectChanges();

      const compiled = fixture.nativeElement as HTMLElement;
      const dialog = compiled.querySelector('dialog')!;
      dialog.showModal = () => dialog.setAttribute('open', '');
      dialog.close = () => dialog.removeAttribute('open');

      expect(compiled.querySelector('article app-book-cover img')?.getAttribute('src')).toBe(
        'blob:library-cover',
      );
      compiled.querySelector<HTMLButtonElement>('button[aria-label="Delete book"]')?.click();
      fixture.detectChanges();
      expect(dialog.querySelector('app-book-cover img')?.getAttribute('src')).toBe(
        'blob:library-cover',
      );
      expect(dialog.querySelector('app-book-cover img')?.getAttribute('src')).not.toBe(
        'https://covers.example/fallback.jpg',
      );
      fixture.destroy();
    } finally {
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
    }
  });

  it('keeps the confirmation open and reports a delete error', async () => {
    deleteFails = true;
    const fixture = TestBed.createComponent(Library);
    await fixture.whenStable();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const dialog = compiled.querySelector('dialog')!;
    dialog.showModal = () => dialog.setAttribute('open', '');
    dialog.close = () => {
      dialog.removeAttribute('open');
      dialog.dispatchEvent(new Event('close'));
    };

    const readingBook = [...compiled.querySelectorAll('article')].find((article) =>
      article.textContent?.includes('Reading book'),
    )!;
    readingBook.querySelector<HTMLButtonElement>('button[aria-label="Delete book"]')!.click();
    fixture.detectChanges();
    [...dialog.querySelectorAll('button')]
      .find((button) => button.textContent?.trim() === 'Yes, remove')
      ?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(dialog.open).toBe(true);
    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain(
      'This book could not be removed. Please try again.',
    );
    expect(compiled.querySelectorAll('article')).toHaveLength(3);
  });

  it('shows the local storage notice when signed out', async () => {
    const fixture = TestBed.createComponent(Library);
    await fixture.whenStable();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Stored on this device');
    expect(cloudRepository.watchAll).not.toHaveBeenCalled();
    expect(cloudRepository.getAll).not.toHaveBeenCalled();
  });

  it('hides the local storage notice and reads the cloud library when signed in', async () => {
    auth.user.set(signedInReader);
    auth.isSignedIn.set(true);
    const fixture = TestBed.createComponent(Library);
    await fixture.whenStable();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).not.toContain('Stored on this device');
    expect(cloudRepository.watchAll).toHaveBeenCalledTimes(1);
    expect(cloudRepository.getAll).not.toHaveBeenCalled();
    expect(compiled.textContent).toContain('Reading book');
    expect(compiled.textContent).toContain('All changes synced');
  });
});
