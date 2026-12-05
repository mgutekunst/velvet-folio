import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { provideTranslocoMessageformat } from '@jsverse/transloco-messageformat';
import { Book } from '../books/book';
import { BookRepository } from '../books/book-repository';
import { Dashboard } from './dashboard';

describe('Dashboard', () => {
  let repository: { getAll: () => Promise<Book[]>; put: (book: Book) => Promise<void> };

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
        { provide: BookRepository, useValue: repository },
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
    expect(compiled.querySelectorAll('app-book-preview')).toHaveLength(0);
    expect(compiled.querySelector('a[routerLink="/books/new"]')).toBeTruthy();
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
