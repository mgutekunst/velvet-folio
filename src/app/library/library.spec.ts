import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Book } from '../books/book';
import { BookRepository } from '../books/book-repository';
import { Library } from './library';

describe('Library', () => {
  const books: Book[] = [
    { id: 'one', title: 'Reading book', status: 'currently-reading', createdAt: 1 },
    { id: 'two', title: 'Finished book', status: 'read', createdAt: 2, completedAt: 3 },
    { id: 'three', title: 'Next book', status: 'want-to-read', createdAt: 4 },
  ];

  beforeEach(async () => {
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
                errors: { load: 'Load failed', retry: 'Try again' },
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
                errors: { load: 'Laden fehlgeschlagen', retry: 'Erneut versuchen' },
              },
              common: { loading: 'Lädt' },
            },
          },
          translocoConfig: { availableLangs: ['de', 'en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([]),
        {
          provide: BookRepository,
          useValue: { getAll: async () => books, put: async () => undefined },
        },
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
    expect(compiled.querySelector('a[href="/books/one/edit"]')).not.toBeNull();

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
});
