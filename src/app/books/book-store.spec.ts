import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { AuthUser } from '../auth/auth-user';
import { AuthService } from '../auth/auth.service';
import { Book } from './book';
import { BookStore } from './book-store';
import { CloudBookRepository } from './cloud-book-repository';
import { LocalBookRepository } from './local-book-repository';
import { vi } from 'vitest';

const signedInReader: AuthUser = {
  uid: 'reader-1',
  email: 'reader@example.com',
  emailVerified: true,
  displayName: 'Reader',
  photoURL: null,
  providerIds: ['password'],
};

function repositoryFake(books: Book[] = []) {
  return {
    getAll: vi.fn(async (): Promise<Book[]> => [...books]),
    put: vi.fn(async (_book: Book): Promise<void> => undefined),
    delete: vi.fn(async (_id: string): Promise<void> => undefined),
  };
}

describe('BookStore', () => {
  it('does not publish an unsaved book when IndexedDB persistence fails', async () => {
    const repository = {
      getAll: async (): Promise<Book[]> => [],
      put: async (): Promise<void> => {
        throw new Error('quota exceeded');
      },
    };

    await TestBed.configureTestingModule({
      providers: [{ provide: LocalBookRepository, useValue: repository }],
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
      providers: [{ provide: LocalBookRepository, useValue: repository }],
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
      providers: [{ provide: LocalBookRepository, useValue: repository }],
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
      providers: [{ provide: LocalBookRepository, useValue: repository }],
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
      providers: [{ provide: LocalBookRepository, useValue: repository }],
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
      providers: [{ provide: LocalBookRepository, useValue: repository }],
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

  it('reads the local repository while auth is loading or signed out', async () => {
    const localBook: Book = {
      id: 'local',
      title: 'Local Book',
      status: 'want-to-read',
      createdAt: 1,
    };
    const auth = { user: signal<AuthUser | null | undefined>(undefined) };
    const local = repositoryFake([localBook]);
    const cloud = repositoryFake([{ ...localBook, id: 'cloud', title: 'Cloud Book' }]);

    await TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: LocalBookRepository, useValue: local },
        { provide: CloudBookRepository, useValue: cloud },
      ],
    }).compileComponents();

    const store = TestBed.inject(BookStore);
    const applicationRef = TestBed.inject(ApplicationRef);
    await applicationRef.whenStable();

    expect(local.getAll).toHaveBeenCalledTimes(1);
    expect(cloud.getAll).not.toHaveBeenCalled();
    expect(store.books()).toEqual([localBook]);

    auth.user.set(null);
    await applicationRef.whenStable();

    expect(local.getAll).toHaveBeenCalledTimes(2);
    expect(cloud.getAll).not.toHaveBeenCalled();
    expect(store.books()).toEqual([localBook]);
  });

  it('reads the cloud repository when signed in', async () => {
    const cloudBook: Book = {
      id: 'cloud',
      title: 'Cloud Book',
      status: 'currently-reading',
      currentPage: 20,
      totalPages: 100,
      createdAt: 2,
    };
    const auth = { user: signal<AuthUser | null | undefined>(signedInReader) };
    const local = repositoryFake([
      { id: 'local', title: 'Local Book', status: 'want-to-read', createdAt: 1 },
    ]);
    const cloud = repositoryFake([cloudBook]);

    await TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: LocalBookRepository, useValue: local },
        { provide: CloudBookRepository, useValue: cloud },
      ],
    }).compileComponents();

    const store = TestBed.inject(BookStore);
    await TestBed.inject(ApplicationRef).whenStable();

    expect(cloud.getAll).toHaveBeenCalledTimes(1);
    expect(local.getAll).not.toHaveBeenCalled();
    expect(store.books()).toEqual([cloudBook]);
  });

  it('reloads from the matching repository when the auth user or uid changes', async () => {
    const localBook: Book = {
      id: 'local',
      title: 'Local Book',
      status: 'want-to-read',
      createdAt: 1,
    };
    const firstReaderBook: Book = {
      id: 'cloud-1',
      title: 'First reader book',
      status: 'read',
      createdAt: 2,
    };
    const secondReaderBook: Book = {
      id: 'cloud-2',
      title: 'Second reader book',
      status: 'read',
      createdAt: 3,
    };
    const auth = { user: signal<AuthUser | null | undefined>(null) };
    const local = repositoryFake([localBook]);
    const cloud = {
      getAll: vi.fn(async (): Promise<Book[]> => {
        const uid = auth.user()?.uid;
        return uid === 'reader-2' ? [secondReaderBook] : [firstReaderBook];
      }),
      put: vi.fn(async (_book: Book): Promise<void> => undefined),
      delete: vi.fn(async (_id: string): Promise<void> => undefined),
    };

    await TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: LocalBookRepository, useValue: local },
        { provide: CloudBookRepository, useValue: cloud },
      ],
    }).compileComponents();

    const store = TestBed.inject(BookStore);
    const applicationRef = TestBed.inject(ApplicationRef);
    await applicationRef.whenStable();
    expect(store.books()).toEqual([localBook]);

    auth.user.set(signedInReader);
    await applicationRef.whenStable();
    expect(cloud.getAll).toHaveBeenCalledTimes(1);
    expect(store.books()).toEqual([firstReaderBook]);

    auth.user.set({ ...signedInReader, uid: 'reader-2' });
    await applicationRef.whenStable();
    expect(cloud.getAll).toHaveBeenCalledTimes(2);
    expect(store.books()).toEqual([secondReaderBook]);

    auth.user.set(null);
    await applicationRef.whenStable();
    expect(local.getAll).toHaveBeenCalledTimes(2);
    expect(store.books()).toEqual([localBook]);
  });

  it('saves and removes through the local repository when signed out', async () => {
    const auth = { user: signal<AuthUser | null | undefined>(null) };
    const local = repositoryFake();
    const cloud = repositoryFake();

    await TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: LocalBookRepository, useValue: local },
        { provide: CloudBookRepository, useValue: cloud },
      ],
    }).compileComponents();

    const store = TestBed.inject(BookStore);
    const applicationRef = TestBed.inject(ApplicationRef);
    await applicationRef.whenStable();
    const book: Book = { id: 'book', title: 'A Book', status: 'want-to-read', createdAt: 1 };

    expect(await store.save(book)).toBe(true);
    expect(local.put).toHaveBeenCalledTimes(1);
    expect(cloud.put).not.toHaveBeenCalled();
    expect(local.put.mock.calls[0][0].updatedAt).toEqual(expect.any(Number));

    expect(await store.remove(book)).toBe(true);
    await applicationRef.whenStable();
    expect(local.delete).toHaveBeenCalledWith('book');
    expect(cloud.delete).not.toHaveBeenCalled();
    expect(local.getAll).toHaveBeenCalledTimes(2);
    expect(cloud.getAll).not.toHaveBeenCalled();
  });

  it('saves and removes through the cloud repository when signed in', async () => {
    const auth = { user: signal<AuthUser | null | undefined>(signedInReader) };
    const local = repositoryFake();
    const cloud = repositoryFake();

    await TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: LocalBookRepository, useValue: local },
        { provide: CloudBookRepository, useValue: cloud },
      ],
    }).compileComponents();

    const store = TestBed.inject(BookStore);
    const applicationRef = TestBed.inject(ApplicationRef);
    await applicationRef.whenStable();
    const book: Book = { id: 'book', title: 'A Book', status: 'want-to-read', createdAt: 1 };

    expect(await store.save(book)).toBe(true);
    expect(cloud.put).toHaveBeenCalledTimes(1);
    expect(local.put).not.toHaveBeenCalled();
    expect(cloud.put.mock.calls[0][0].updatedAt).toEqual(expect.any(Number));
    expect(store.books()).toEqual([cloud.put.mock.calls[0][0]]);

    expect(await store.remove(book)).toBe(true);
    await applicationRef.whenStable();
    expect(cloud.delete).toHaveBeenCalledWith('book');
    expect(local.delete).not.toHaveBeenCalled();
    expect(cloud.getAll).toHaveBeenCalledTimes(2);
    expect(local.getAll).not.toHaveBeenCalled();
  });

});
