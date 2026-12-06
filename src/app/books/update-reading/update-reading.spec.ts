import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { Book } from '../book';
import { BookRepository } from '../book-repository';
import { UpdateReading } from './update-reading';

@Component({ template: '' })
class LibraryRouteStub {}

describe('UpdateReading', () => {
  let savedBook: Book;
  let putCalls: number;

  beforeEach(async () => {
    putCalls = 0;
    savedBook = {
      id: 'book',
      title: 'A Book',
      status: 'currently-reading',
      currentPage: 10,
      totalPages: 300,
      createdAt: 1,
    };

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
                  coverUrl: 'Cover URL',
                  coverHelp: 'Online only',
                  status: 'Reading state',
                  currentPage: 'Current page',
                  totalPages: 'Pages',
                },
                status: {
                  'want-to-read': 'Want to read',
                  'currently-reading': 'Currently reading',
                  read: 'Read',
                },
                validation: {
                  'current-exceeds-total': 'Current page cannot exceed total pages.',
                },
                update: { title: 'Update reading', submit: 'Save changes' },
                edit: {
                  title: 'Edit book details',
                  subtitle: 'Edit the book.',
                  submit: 'Save changes',
                },
                progressHint: { missingTotal: 'Add pages', missingCurrent: 'Add current page' },
                errors: { load: 'Load failed', save: 'Save failed', retry: 'Try again' },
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
        {
          provide: BookRepository,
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

  it('binds the route parameter to the component id input', async () => {
    const harness = await RouterTestingHarness.create();
    const component = await harness.navigateByUrl('/books/book/reading', UpdateReading);

    expect(component.id()).toBe('book');
    expect(component.formMode()).toBe('reading');
  });

  it('uses the edit route to save changed book details', async () => {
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
    expect(savedBook.coverUrl).toBe('https://covers.example/revised.jpg');
    expect(savedBook.status).toBe('want-to-read');
    expect(savedBook.currentPage).toBe(45);
    expect(savedBook.totalPages).toBe(400);
    expect(savedBook.updatedAt).toEqual(expect.any(Number));
    expect(putCalls).toBe(1);
  });

  it('hydrates signal fields and saves updated reading progress', async () => {
    const fixture = TestBed.createComponent(UpdateReading);
    fixture.componentRef.setInput('id', 'book');
    await fixture.whenStable();
    fixture.detectChanges();

    const pageInput = fixture.nativeElement.querySelector(
      '#reading-current-page',
    ) as HTMLInputElement;
    const status = fixture.nativeElement.querySelector('#reading-status') as HTMLSelectElement;
    expect(pageInput.value).toBe('10');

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
    expect(savedBook.updatedAt).toEqual(expect.any(Number));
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
