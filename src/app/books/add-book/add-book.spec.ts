import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { vi } from 'vitest';
import { Book } from '../book';
import { BookRepository } from '../book-repository';
import { AddBook } from './add-book';

@Component({ template: '' })
class LibraryRouteStub {}

describe('AddBook', () => {
  let savedBooks: Book[];
  let repository: { getAll: () => Promise<Book[]>; put: (book: Book) => Promise<void> };

  beforeEach(async () => {
    savedBooks = [];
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
                  coverUrl: 'Cover URL',
                  coverHelp: 'Online only',
                  status: 'Reading state',
                  currentPage: 'Current page',
                  totalPages: 'Total pages',
                },
                add: { title: 'Add a book', subtitle: 'Add a book.', submit: 'Add to library' },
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
                  'invalid-total': 'Total pages must be a whole number greater than zero.',
                  'invalid-current': 'Current page must be a whole number zero or greater.',
                  'current-exceeds-total': 'Current page cannot exceed total pages.',
                  coverUrl: 'Enter a valid HTTPS image URL.',
                  status: 'Choose a reading state.',
                },
                errors: { load: 'Load failed', save: 'Save failed', retry: 'Try again' },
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
                  coverUrl: 'Cover-URL',
                  coverHelp: 'Nur online',
                  status: 'Lesestatus',
                  currentPage: 'Aktuelle Seite',
                  totalPages: 'Seitenzahl',
                },
                add: {
                  title: 'Buch hinzufügen',
                  subtitle: 'Buch hinzufügen.',
                  submit: 'Hinzufügen',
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
                },
              },
            },
          },
          translocoConfig: { availableLangs: ['de', 'en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        provideRouter([{ path: 'library', component: LibraryRouteStub }]),
        { provide: BookRepository, useValue: repository },
      ],
    }).compileComponents();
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

  it('saves an explicitly entered book and optional HTTPS cover', async () => {
    const fixture = await createFixture();
    setInput(fixture, '#book-title', '  A New Book  ');
    setInput(fixture, '#book-author', 'A. Writer');
    setInput(fixture, '#book-cover-url', 'https://covers.example/book.jpg');
    fixture.nativeElement.querySelector('button[type="submit"]').click();
    await fixture.whenStable();

    expect(savedBooks).toHaveLength(1);
    expect(savedBooks[0].title).toBe('A New Book');
    expect(savedBooks[0].author).toBe('A. Writer');
    expect(savedBooks[0].coverUrl).toBe('https://covers.example/book.jpg');
    expect(savedBooks[0].status).toBe('want-to-read');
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
