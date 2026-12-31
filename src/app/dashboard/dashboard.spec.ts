import { WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { provideTranslocoMessageformat } from '@jsverse/transloco-messageformat';
import { vi } from 'vitest';
import type { AuthUser } from '../auth/auth-user';
import { AuthService } from '../auth/auth.service';
import { Book } from '../books/book';
import { BookLibrarySnapshot } from '../books/book-repository';
import { CloudBookRepository } from '../books/cloud-book-repository';
import { LocalBookRepository } from '../books/local-book-repository';
import { LocalLibraryLinkService } from '../books/local-library-link.service';
import { Dashboard } from './dashboard';

const signedInReader: AuthUser = {
  uid: 'reader-1',
  email: 'reader@example.com',
  emailVerified: true,
  displayName: 'Reader',
  photoURL: null,
  providerIds: ['password'],
};

describe('Dashboard', () => {
  let repository: { getAll: () => Promise<Book[]>; put: (book: Book) => Promise<void> };
  let auth: {
    user: WritableSignal<AuthUser | null | undefined>;
    isSignedIn: WritableSignal<boolean>;
  };
  let linker: {
    shouldOffer: WritableSignal<boolean>;
    localBookCount: WritableSignal<number>;
    linking: WritableSignal<boolean>;
    error: WritableSignal<boolean>;
    linkLocalBooks: ReturnType<typeof vi.fn>;
    dismissOffer: ReturnType<typeof vi.fn>;
  };
  let cloudBooks: Book[];
  let cloudRepository: {
    getAll: ReturnType<typeof vi.fn>;
    put: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    watchAll: ReturnType<typeof vi.fn>;
  };

  const books: Book[] = [
    {
      id: 'reading',
      title: 'The Book in Progress',
      author: 'A. Reader',
      status: 'currently-reading',
      currentPage: 25,
      totalPages: 100,
      createdAt: 1,
    },
    {
      id: 'reading-two',
      title: 'Another Book in Progress',
      status: 'currently-reading',
      currentPage: 10,
      totalPages: 40,
      createdAt: 0,
    },
    {
      id: 'read',
      title: 'The Finished Book',
      status: 'read',
      currentPage: 200,
      totalPages: 200,
      createdAt: 2,
      completedAt: 10,
    },
    {
      id: 'wishlist',
      title: 'The Next Book',
      status: 'want-to-read',
      createdAt: 3,
    },
  ];

  beforeEach(async () => {
    repository = {
      getAll: async () => books,
      put: async () => undefined,
    };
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
    cloudBooks = [...books];
    cloudRepository = {
      getAll: vi.fn(async (): Promise<Book[]> => [...cloudBooks]),
      put: vi.fn(async (): Promise<void> => undefined),
      delete: vi.fn(async (): Promise<void> => undefined),
      watchAll: vi.fn(
        (
          onSnapshot: (snapshot: BookLibrarySnapshot) => void,
          _onError: (error: unknown) => void,
        ) => {
          onSnapshot({
            books: [...cloudBooks],
            fromCache: false,
            hasPendingWrites: false,
          });
          return vi.fn();
        },
      ),
    };

    await TestBed.configureTestingModule({
      imports: [
        Dashboard,
        TranslocoTestingModule.forRoot({
          langs: {
            de: {
              navigation: {
                skipLink: 'Zum Inhalt springen',
                homeLabel: 'Start',
                brandline: 'Leseecke',
                addBook: 'Buch hinzufügen',
                label: 'Navigation',
                home: 'Start',
                library: 'Bibliothek',
                add: 'Hinzufügen',
              },
              dashboard: {
                eyebrow: 'Deine Leseecke',
                greeting: {
                  title: 'Ein kleines Zuhause für Bücher',
                  question: 'Was liest du als Nächstes?',
                },
                quote: {
                  label: 'Gedanke',
                  text: 'Jede Seite öffnet eine neue Welt.',
                  source: 'Heute',
                },
                stats: {
                  label: 'Bücher',
                  bookCount: '{count, plural, =0 {Keine Bücher} one {# Buch} other {# Bücher}}',
                },
                sections: {
                  reading: 'Lese ich gerade',
                  recentlyRead: 'Zuletzt gelesen',
                  viewAll: 'Alle anzeigen',
                  wishlist: 'Möchte ich lesen',
                },
                empty: {
                  title: 'Hier beginnt deine Bibliothek',
                  description: 'Füge ein Buch hinzu.',
                },
                localStorageNotice: 'Lokal gespeichert',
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
                progressHint: {
                  missingTotal: 'Seitenzahl ergänzen',
                  missingCurrent: 'Aktuelle Seite ergänzen',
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
              library: { updateReading: 'Lesestatus ändern' },
            },
            en: {
              navigation: {
                skipLink: 'Skip to content',
                homeLabel: 'Home',
                brandline: 'Reading corner',
                addBook: 'Add book',
                label: 'Navigation',
                home: 'Home',
                library: 'Library',
                add: 'Add',
              },
              dashboard: {
                eyebrow: 'Your reading corner',
                greeting: { title: 'A little space for books', question: 'What next?' },
                quote: { label: 'Thought', text: 'Every page opens a new world.', source: 'Today' },
                stats: {
                  label: 'Books',
                  bookCount: '{count, plural, =0 {No books} one {# book} other {# books}}',
                },
                sections: {
                  reading: 'Currently reading',
                  recentlyRead: 'Recently read',
                  viewAll: 'View all',
                  wishlist: 'Want to read',
                },
                empty: { title: 'Your library starts here', description: 'Add a book.' },
                localStorageNotice: 'Stored on this device',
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
                progressHint: {
                  missingTotal: 'Add total pages',
                  missingCurrent: 'Add current page',
                },
                sync: {
                  offline: 'Offline — showing saved books.',
                  pending: 'Syncing changes…',
                  synced: 'All changes synced',
                  error: 'Some changes could not be synced.',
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
              library: { updateReading: 'Update reading' },
            },
          },
          translocoConfig: {
            availableLangs: ['de', 'en'],
            defaultLang: 'de',
            reRenderOnLangChange: true,
          },
        }),
      ],
      providers: [
        provideRouter([]),
        provideTranslocoMessageformat({ locales: ['en', 'de'] }),
        { provide: AuthService, useValue: auth },
        { provide: LocalBookRepository, useValue: repository },
        { provide: CloudBookRepository, useValue: cloudRepository },
        { provide: LocalLibraryLinkService, useValue: linker },
      ],
    }).compileComponents();
  });

  it('renders dashboard counts and one live book per reading state', async () => {
    const fixture = TestBed.createComponent(Dashboard);
    await fixture.whenStable();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Ein kleines Zuhause');
    expect(compiled.textContent).toContain('The Book in Progress');
    expect(compiled.textContent).toContain('The Finished Book');
    expect(compiled.textContent).toContain('The Next Book');
    expect(compiled.querySelectorAll('app-book-preview')).toHaveLength(3);
    expect(compiled.textContent).toContain('1 Buch');
    expect(compiled.textContent).toContain('2 Bücher');
  });

  it('updates translated copy when the active language changes', async () => {
    const fixture = TestBed.createComponent(Dashboard);
    await fixture.whenStable();
    fixture.detectChanges();

    TestBed.inject(TranslocoService).setActiveLang('en');
    await fixture.whenStable();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('A little space for books');
    expect(compiled.textContent).toContain('2 books');
  });

  it('shows a real empty-library state without demo books', async () => {
    repository.getAll = async () => [];
    const fixture = TestBed.createComponent(Dashboard);
    await fixture.whenStable();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Hier beginnt deine Bibliothek');
    expect(compiled.textContent).toContain('Keine Bücher');
    expect(compiled.textContent).toContain('Lokal gespeichert');
    expect(compiled.querySelectorAll('app-book-preview')).toHaveLength(0);
    expect(compiled.querySelector('a[routerLink="/books/new"]')).toBeTruthy();
  });

  it('hides the local storage notice when signed in and reads the cloud library', async () => {
    auth.user.set(signedInReader);
    auth.isSignedIn.set(true);
    const fixture = TestBed.createComponent(Dashboard);
    await fixture.whenStable();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).not.toContain('Lokal gespeichert');
    expect(compiled.textContent).toContain('The Book in Progress');
    expect(cloudRepository.watchAll).toHaveBeenCalledTimes(1);
    expect(cloudRepository.getAll).not.toHaveBeenCalled();
    expect(compiled.textContent).toContain('Alle Änderungen sind synchronisiert');
  });

  it('hides the local storage notice in the empty state when signed in', async () => {
    auth.user.set(signedInReader);
    auth.isSignedIn.set(true);
    cloudBooks = [];
    const fixture = TestBed.createComponent(Dashboard);
    await fixture.whenStable();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Hier beginnt deine Bibliothek');
    expect(compiled.textContent).not.toContain('Lokal gespeichert');
    expect(cloudRepository.watchAll).toHaveBeenCalledTimes(1);
  });

  it('shows the local library link offer when the linker offers it', async () => {
    linker.shouldOffer.set(true);
    linker.localBookCount.set(2);
    const fixture = TestBed.createComponent(Dashboard);
    await fixture.whenStable();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-local-library-offer aside')).toBeTruthy();
    expect(compiled.textContent).toContain('2 Bücher sind auf diesem Gerät gespeichert');
  });

  it('explains why progress is unavailable when a reading book has no page count', async () => {
    repository.getAll = async () => [
      { ...books[0], currentPage: undefined, totalPages: undefined },
    ];
    const fixture = TestBed.createComponent(Dashboard);
    await fixture.whenStable();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Seitenzahl ergänzen');
  });
});
