import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Book } from './book';
import { BookRepository } from './book-repository';
import { BookStore } from './book-store';
import { vi } from 'vitest';

describe('BookStore', () => {
  it('does not publish an unsaved book when IndexedDB persistence fails', async () => {
    const repository = {
      getAll: async (): Promise<Book[]> => [],
      put: async (): Promise<void> => {
        throw new Error('quota exceeded');
      },
    };

    await TestBed.configureTestingModule({
      providers: [{ provide: BookRepository, useValue: repository }],
    }).compileComponents();

    const store = TestBed.inject(BookStore);
    await TestBed.inject(ApplicationRef).whenStable();
    expect(store.booksResource.status()).toBe('resolved');
    const saved = await store.save({
      id: 'book',
      title: 'A Book',
      status: 'want-to-read',
      createdAt: 1,
    });

    expect(saved).toBe(false);
    expect(store.books()).toEqual([]);
  });

  it('stamps every persisted and published book with its latest update time', async () => {
    const savedBooks: Book[] = [];
    const repository = {
      getAll: async (): Promise<Book[]> => [],
      put: async (book: Book): Promise<void> => {
        savedBooks.push(book);
      },
    };

    await TestBed.configureTestingModule({
      providers: [{ provide: BookRepository, useValue: repository }],
    }).compileComponents();

    const store = TestBed.inject(BookStore);
    await TestBed.inject(ApplicationRef).whenStable();
    const book: Book = {
      id: 'book',
      title: 'A Book',
      status: 'want-to-read',
      createdAt: 1,
    };
    const now = vi.spyOn(Date, 'now').mockReturnValueOnce(100).mockReturnValueOnce(200);

    expect(await store.save(book)).toBe(true);
    expect(savedBooks[0].updatedAt).toBe(100);
    expect(store.books()[0].updatedAt).toBe(100);

    expect(await store.save({ ...book, title: 'Edited title' })).toBe(true);
    expect(savedBooks[1].updatedAt).toBe(200);
    expect(store.books()[0].updatedAt).toBe(200);
    now.mockRestore();
  });

  it('removes a persisted book and refreshes the library', async () => {
    const book: Book = {
      id: 'book',
      title: 'A Book',
      status: 'want-to-read',
      createdAt: 1,
    };
    let persistedBooks = [book];
    const deletedIds: string[] = [];
    const repository = {
      getAll: async (): Promise<Book[]> => [...persistedBooks],
      put: async (): Promise<void> => undefined,
      delete: async (id: string): Promise<void> => {
        deletedIds.push(id);
        persistedBooks = persistedBooks.filter((entry) => entry.id !== id);
      },
    };

    await TestBed.configureTestingModule({
      providers: [{ provide: BookRepository, useValue: repository }],
    }).compileComponents();

    const store = TestBed.inject(BookStore);
    const applicationRef = TestBed.inject(ApplicationRef);
    await applicationRef.whenStable();

    expect(await store.remove(book)).toBe(true);
    await applicationRef.whenStable();

    expect(deletedIds).toEqual(['book']);
    expect(store.books()).toEqual([]);
  });

  it('keeps the book in the library when persistence fails during deletion', async () => {
    const book: Book = {
      id: 'book',
      title: 'A Book',
      status: 'want-to-read',
      createdAt: 1,
    };
    const repository = {
      getAll: async (): Promise<Book[]> => [book],
      put: async (): Promise<void> => undefined,
      delete: async (): Promise<void> => {
        throw new Error('quota exceeded');
      },
    };

    await TestBed.configureTestingModule({
      providers: [{ provide: BookRepository, useValue: repository }],
    }).compileComponents();

    const store = TestBed.inject(BookStore);
    await TestBed.inject(ApplicationRef).whenStable();

    expect(await store.remove(book)).toBe(false);
    expect(store.books()).toEqual([book]);
  });

  it('surfaces a library load error instead of returning an empty library', async () => {
    const repository = {
      getAll: async (): Promise<Book[]> => {
        throw new Error('database unavailable');
      },
      put: async (): Promise<void> => undefined,
    };

    await TestBed.configureTestingModule({
      providers: [{ provide: BookRepository, useValue: repository }],
    }).compileComponents();

    const store = TestBed.inject(BookStore);
    await TestBed.inject(ApplicationRef).whenStable();

    expect(store.booksResource.error()).toBeInstanceOf(Error);
    expect(store.books()).toEqual([]);
  });

  it('reloads the resource after an initial load failure', async () => {
    let attempts = 0;
    const repository = {
      getAll: async (): Promise<Book[]> => {
        attempts += 1;
        if (attempts === 1) {
          throw new Error('database unavailable');
        }
        return [
          {
            id: 'book',
            title: 'A Book',
            status: 'want-to-read',
            createdAt: 1,
          },
        ];
      },
      put: async (): Promise<void> => undefined,
    };

    await TestBed.configureTestingModule({
      providers: [{ provide: BookRepository, useValue: repository }],
    }).compileComponents();

    const store = TestBed.inject(BookStore);
    const applicationRef = TestBed.inject(ApplicationRef);
    await applicationRef.whenStable();
    expect(store.booksResource.error()).toBeInstanceOf(Error);

    expect(store.retry()).toBe(true);
    await applicationRef.whenStable();

    expect(attempts).toBe(2);
    expect(store.booksResource.error()).toBeUndefined();
    expect(store.books()).toHaveLength(1);
  });
});
