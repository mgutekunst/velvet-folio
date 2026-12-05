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
            { path: 'books/:id/reading', component: UpdateReading },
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
