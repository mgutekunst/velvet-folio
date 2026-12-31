import { ApplicationRef, WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../auth/auth-user';
import { AuthService } from '../auth/auth.service';
import { NetworkStatus } from '../shared/network-status';
import { Book } from './book';
import { BookLibrarySnapshot } from './book-repository';
import { BookStore } from './book-store';
import { CloudBookRepository } from './cloud-book-repository';
import { LocalBookRepository } from './local-book-repository';

const signedInReader: AuthUser = {
  uid: 'reader-1',
  email: 'reader@example.com',
  emailVerified: true,
  displayName: 'Reader',
  photoURL: null,
  providerIds: ['password'],
};

const secondReader: AuthUser = {
  ...signedInReader,
  uid: 'reader-2',
  email: 'second@example.com',
};

interface LocalRepositoryLike {
  getAll: () => Promise<Book[]>;
  put?: (book: Book) => Promise<void>;
  delete?: (id: string) => Promise<void>;
}

interface CloudSubscriber {
  onSnapshot: (snapshot: BookLibrarySnapshot) => void;
  onError: (error: unknown) => void;
  unsubscribe: ReturnType<typeof vi.fn>;
}

interface CloudMetadata {
  fromCache?: boolean;
  hasPendingWrites?: boolean;
}

function repositoryFake(books: Book[] = []) {
  return {
    getAll: vi.fn(async (): Promise<Book[]> => [...books]),
    put: vi.fn(async (_book: Book): Promise<void> => undefined),
    delete: vi.fn(async (_id: string): Promise<void> => undefined),
  };
}

function cloudRepositoryFake() {
  const subscribers: CloudSubscriber[] = [];
  let autoSnapshot: (() => Book[]) | null = () => [];
  let autoMetadata: CloudMetadata = {};

  const watchAll = vi.fn(
    (onSnapshot: CloudSubscriber['onSnapshot'], onError: CloudSubscriber['onError']) => {
      const subscriber: CloudSubscriber = { onSnapshot, onError, unsubscribe: vi.fn() };
      subscribers.push(subscriber);
      const buildSnapshot = autoSnapshot;
      if (buildSnapshot) {
        queueMicrotask(() => {
          if (subscriber.unsubscribe.mock.calls.length > 0) {
            return;
          }
          subscriber.onSnapshot({
            books: buildSnapshot(),
            fromCache: autoMetadata.fromCache ?? false,
            hasPendingWrites: autoMetadata.hasPendingWrites ?? false,
          });
        });
      }
      return subscriber.unsubscribe;
    },
  );
  const getAll = vi.fn(async (): Promise<Book[]> => []);
  const put = vi.fn(async (_book: Book): Promise<void> => undefined);
  const deleteBook = vi.fn(async (_id: string): Promise<void> => undefined);

  return {
    getAll,
    put,
    delete: deleteBook,
    watchAll,
    subscribers,
    setAutoSnapshot(books: Book[] | (() => Book[]), metadata: CloudMetadata = {}) {
      autoSnapshot = typeof books === 'function' ? books : () => [...books];
      autoMetadata = metadata;
    },
    disableAutoSnapshot() {
      autoSnapshot = null;
    },
    latest(): CloudSubscriber {
      const subscriber = subscribers[subscribers.length - 1];
      if (!subscriber) {
        throw new Error('No watchAll subscription');
      }
      return subscriber;
    },
    emit(books: Book[], metadata: CloudMetadata = {}) {
      this.latest().onSnapshot({
        books,
        fromCache: metadata.fromCache ?? false,
        hasPendingWrites: metadata.hasPendingWrites ?? false,
      });
    },
  };
}

async function setupStore(
  options: {
    user?: AuthUser | null;
    auth?: { user: WritableSignal<AuthUser | null | undefined> };
    local?: LocalRepositoryLike;
    cloud?: ReturnType<typeof cloudRepositoryFake>;
    online?: WritableSignal<boolean>;
  } = {},
) {
  const auth = options.auth ?? {
    user: signal<AuthUser | null | undefined>(options.user ?? null),
  };
  const online = options.online ?? signal(true);
  const local = options.local ?? repositoryFake();
  const cloud = options.cloud ?? cloudRepositoryFake();

  await TestBed.configureTestingModule({
    providers: [
      { provide: AuthService, useValue: auth },
      { provide: NetworkStatus, useValue: { isOnline: online.asReadonly() } },
      { provide: LocalBookRepository, useValue: local },
      { provide: CloudBookRepository, useValue: cloud },
    ],
  }).compileComponents();

  const store = TestBed.inject(BookStore);
  const appRef = TestBed.inject(ApplicationRef);
  return { store, appRef, auth, online, local, cloud };
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe('BookStore', () => {
  it('does not publish an unsaved book when IndexedDB persistence fails', async () => {
    const repository = {
      getAll: async (): Promise<Book[]> => [],
      put: async (): Promise<void> => {
        throw new Error('quota exceeded');
      },
    };

    const { store, appRef } = await setupStore({ local: repository });
    await appRef.whenStable();
    expect(store.hasValue()).toBe(true);
    expect(store.isLoading()).toBe(false);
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

    const { store, appRef } = await setupStore({ local: repository });
    await appRef.whenStable();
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

    const { store, appRef } = await setupStore({ local: repository });
    await appRef.whenStable();

    expect(await store.remove(book)).toBe(true);
    await appRef.whenStable();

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

    const { store, appRef } = await setupStore({ local: repository });
    await appRef.whenStable();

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

    const { store, appRef } = await setupStore({ local: repository });
    await appRef.whenStable();

    expect(store.loadError()).toBeInstanceOf(Error);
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

    const { store, appRef } = await setupStore({ local: repository });
    await appRef.whenStable();
    expect(store.loadError()).toBeInstanceOf(Error);

    expect(store.retry()).toBe(true);
    await appRef.whenStable();

    expect(attempts).toBe(2);
    expect(store.loadError()).toBeUndefined();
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
    const cloud = cloudRepositoryFake();

    const { store, appRef } = await setupStore({ auth, local, cloud });
    await appRef.whenStable();

    expect(local.getAll).toHaveBeenCalledTimes(1);
    expect(cloud.watchAll).not.toHaveBeenCalled();
    expect(cloud.getAll).not.toHaveBeenCalled();
    expect(store.books()).toEqual([localBook]);
    expect(store.syncState()).toBe('local');

    auth.user.set(null);
    await appRef.whenStable();

    expect(local.getAll).toHaveBeenCalledTimes(2);
    expect(cloud.watchAll).not.toHaveBeenCalled();
    expect(store.books()).toEqual([localBook]);
    expect(store.syncState()).toBe('local');
  });

  it('resolves the initial cloud load from the first snapshot', async () => {
    const cloudBook: Book = {
      id: 'cloud',
      title: 'Cloud Book',
      status: 'currently-reading',
      currentPage: 20,
      totalPages: 100,
      createdAt: 2,
    };
    const cloud = cloudRepositoryFake();
    cloud.disableAutoSnapshot();

    const { store, appRef, local } = await setupStore({ user: signedInReader, cloud });
    appRef.tick();

    expect(cloud.watchAll).toHaveBeenCalledTimes(1);
    expect(store.isLoading()).toBe(true);
    expect(store.hasValue()).toBe(false);
    expect(store.books()).toEqual([]);

    cloud.latest().onSnapshot({
      books: [cloudBook],
      fromCache: false,
      hasPendingWrites: false,
    });
    await appRef.whenStable();

    expect(local.getAll).not.toHaveBeenCalled();
    expect(store.isLoading()).toBe(false);
    expect(store.hasValue()).toBe(true);
    expect(store.books()).toEqual([cloudBook]);
    expect(store.syncState()).toBe('synced');
    expect(store.loadError()).toBeUndefined();
  });

  it('updates books and metadata on later cloud snapshots', async () => {
    const cloudBook: Book = {
      id: 'cloud',
      title: 'Cloud Book',
      status: 'want-to-read',
      createdAt: 1,
    };
    const updatedBook: Book = { ...cloudBook, title: 'Updated Cloud Book', updatedAt: 5 };
    const cloud = cloudRepositoryFake();
    cloud.setAutoSnapshot([cloudBook]);

    const { store, appRef } = await setupStore({ user: signedInReader, cloud });
    await appRef.whenStable();
    expect(store.books()).toEqual([cloudBook]);
    expect(store.syncState()).toBe('synced');

    cloud.emit([updatedBook], { hasPendingWrites: true });
    await appRef.whenStable();
    expect(store.books()).toEqual([updatedBook]);
    expect(store.syncState()).toBe('pending');

    cloud.emit([updatedBook], { fromCache: false, hasPendingWrites: false });
    await appRef.whenStable();
    expect(store.syncState()).toBe('synced');
  });

  it('maps snapshot metadata and network status to the sync state', async () => {
    const cloud = cloudRepositoryFake();
    cloud.disableAutoSnapshot();
    const {
      store,
      appRef,
      cloud: cloudRepo,
      online,
    } = await setupStore({
      user: signedInReader,
      cloud,
    });
    appRef.tick();

    expect(store.syncState()).toBe('pending');
    online.set(false);
    expect(store.syncState()).toBe('offline');
    online.set(true);
    expect(store.syncState()).toBe('pending');

    cloudRepo.latest().onSnapshot({
      books: [],
      fromCache: true,
      hasPendingWrites: false,
    });
    await appRef.whenStable();
    expect(store.syncState()).toBe('offline');
    expect(store.loadError()).toBeUndefined();

    cloudRepo.emit([], { hasPendingWrites: true });
    expect(store.syncState()).toBe('pending');

    cloudRepo.emit([], { fromCache: true, hasPendingWrites: true });
    expect(store.syncState()).toBe('pending');

    cloudRepo.emit([], { fromCache: false, hasPendingWrites: false });
    expect(store.syncState()).toBe('synced');

    online.set(false);
    expect(store.syncState()).toBe('offline');
    online.set(true);
    expect(store.syncState()).toBe('synced');
  });

  it('resolves an offline first-run cached empty snapshot without a load error', async () => {
    const online = signal(false);
    const cloud = cloudRepositoryFake();
    cloud.setAutoSnapshot([], { fromCache: true, hasPendingWrites: false });

    const { store, appRef } = await setupStore({ user: signedInReader, cloud, online });
    await appRef.whenStable();

    expect(store.isLoading()).toBe(false);
    expect(store.hasValue()).toBe(true);
    expect(store.books()).toEqual([]);
    expect(store.isEmpty()).toBe(true);
    expect(store.loadError()).toBeUndefined();
    expect(store.syncState()).toBe('offline');
  });

  it('returns true and publishes cloud saves immediately, rolling back and reporting a background rejection', async () => {
    const cloud = cloudRepositoryFake();
    cloud.setAutoSnapshot([]);
    const { store, appRef } = await setupStore({ user: signedInReader, cloud });
    await appRef.whenStable();

    let rejectPut!: (error: unknown) => void;
    cloud.put.mockImplementationOnce(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectPut = reject;
        }),
    );
    const book: Book = {
      id: 'book',
      title: 'A Book',
      status: 'want-to-read',
      createdAt: 1,
    };

    expect(await store.save(book)).toBe(true);
    expect(cloud.put).toHaveBeenCalledTimes(1);
    expect(cloud.put.mock.calls[0][0].updatedAt).toEqual(expect.any(Number));
    expect(store.books()).toEqual([cloud.put.mock.calls[0][0]]);
    expect(store.syncState()).toBe('synced');

    rejectPut(new Error('permission-denied'));
    await flushMicrotasks();

    expect(store.books()).toEqual([]);
    expect(store.syncState()).toBe('error');

    cloud.put.mockImplementationOnce(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectPut = reject;
        }),
    );
    expect(await store.save(book)).toBe(true);
    expect(store.syncState()).toBe('synced');
  });

  it('returns true and removes cloud books immediately, restoring them and reporting a background rejection', async () => {
    const existing: Book = {
      id: 'book',
      title: 'A Book',
      status: 'want-to-read',
      createdAt: 1,
    };
    const cloud = cloudRepositoryFake();
    cloud.setAutoSnapshot([existing]);
    const { store, appRef } = await setupStore({ user: signedInReader, cloud });
    await appRef.whenStable();

    let rejectDelete!: (error: unknown) => void;
    cloud.delete.mockImplementationOnce(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectDelete = reject;
        }),
    );

    expect(await store.remove(existing)).toBe(true);
    expect(cloud.delete).toHaveBeenCalledWith('book');
    expect(store.books()).toEqual([]);

    rejectDelete(new Error('offline'));
    await flushMicrotasks();

    expect(store.books()).toEqual([existing]);
    expect(store.syncState()).toBe('error');
  });

  it('ignores background rejections from a stale account', async () => {
    const cloud = cloudRepositoryFake();
    cloud.setAutoSnapshot([]);
    const auth = { user: signal<AuthUser | null | undefined>(signedInReader) };
    const localBook: Book = {
      id: 'local',
      title: 'Local Book',
      status: 'want-to-read',
      createdAt: 1,
    };
    const local = repositoryFake([localBook]);
    const { store, appRef } = await setupStore({ auth, local, cloud });
    await appRef.whenStable();

    let rejectPut!: (error: unknown) => void;
    cloud.put.mockImplementationOnce(
      () =>
        new Promise<void>((_resolve, reject) => {
          rejectPut = reject;
        }),
    );
    expect(
      await store.save({ id: 'book', title: 'A Book', status: 'want-to-read', createdAt: 1 }),
    ).toBe(true);
    expect(store.books()).toHaveLength(1);

    auth.user.set(null);
    await appRef.whenStable();
    expect(store.books()).toEqual([localBook]);

    rejectPut(new Error('stale rejection'));
    await flushMicrotasks();

    expect(store.books()).toEqual([localBook]);
    expect(store.syncState()).toBe('local');
  });

  it('unsubscribes the old watcher and loads the matching source when the auth user changes', async () => {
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
    const cloud = cloudRepositoryFake();
    cloud.setAutoSnapshot(() =>
      auth.user()?.uid === 'reader-2' ? [secondReaderBook] : [firstReaderBook],
    );

    const { store, appRef } = await setupStore({ auth, local, cloud });
    await appRef.whenStable();
    expect(store.books()).toEqual([localBook]);
    expect(cloud.watchAll).not.toHaveBeenCalled();

    auth.user.set(signedInReader);
    await appRef.whenStable();
    expect(cloud.watchAll).toHaveBeenCalledTimes(1);
    expect(store.books()).toEqual([firstReaderBook]);
    expect(cloud.subscribers[0].unsubscribe).not.toHaveBeenCalled();

    auth.user.set(secondReader);
    await appRef.whenStable();
    expect(cloud.watchAll).toHaveBeenCalledTimes(2);
    expect(cloud.subscribers[0].unsubscribe).toHaveBeenCalledTimes(1);
    expect(store.books()).toEqual([secondReaderBook]);

    cloud.subscribers[0].onSnapshot({
      books: [firstReaderBook],
      fromCache: false,
      hasPendingWrites: false,
    });
    cloud.subscribers[0].onError(new Error('stale watcher error'));
    expect(store.books()).toEqual([secondReaderBook]);
    expect(store.loadError()).toBeUndefined();

    auth.user.set(null);
    await appRef.whenStable();
    expect(cloud.subscribers[1].unsubscribe).toHaveBeenCalledTimes(1);
    expect(local.getAll).toHaveBeenCalledTimes(2);
    expect(store.books()).toEqual([localBook]);

    cloud.subscribers[1].onSnapshot({
      books: [secondReaderBook],
      fromCache: false,
      hasPendingWrites: false,
    });
    expect(store.books()).toEqual([localBook]);
  });

  it('unsubscribes the active cloud watcher when the store is destroyed', async () => {
    const cloud = cloudRepositoryFake();
    cloud.setAutoSnapshot([]);
    const { appRef, cloud: cloudRepo } = await setupStore({ user: signedInReader, cloud });
    await appRef.whenStable();
    expect(cloudRepo.subscribers[0].unsubscribe).not.toHaveBeenCalled();

    TestBed.resetTestingModule();

    expect(cloudRepo.subscribers[0].unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('surfaces an initial watch error and resubscribes on retry', async () => {
    const cloudBook: Book = {
      id: 'cloud',
      title: 'Cloud Book',
      status: 'want-to-read',
      createdAt: 1,
    };
    const cloud = cloudRepositoryFake();
    cloud.disableAutoSnapshot();

    const { store, appRef } = await setupStore({ user: signedInReader, cloud });
    appRef.tick();
    expect(cloud.watchAll).toHaveBeenCalledTimes(1);

    cloud.latest().onError(new Error('permission-denied'));
    await appRef.whenStable();

    expect(store.loadError()).toBeInstanceOf(Error);
    expect(store.loadError()).toMatchObject({ message: 'permission-denied' });
    expect(store.hasValue()).toBe(false);
    expect(store.books()).toEqual([]);

    cloud.setAutoSnapshot([cloudBook]);
    expect(store.retry()).toBe(true);
    await appRef.whenStable();

    expect(cloud.watchAll).toHaveBeenCalledTimes(2);
    expect(store.loadError()).toBeUndefined();
    expect(store.hasValue()).toBe(true);
    expect(store.books()).toEqual([cloudBook]);
  });

  it('surfaces subsequent listener errors and clears them on retry', async () => {
    const cloud = cloudRepositoryFake();
    cloud.setAutoSnapshot([]);
    const { store, appRef } = await setupStore({ user: signedInReader, cloud });
    await appRef.whenStable();

    cloud.latest().onError(new Error('listener failed'));
    expect(store.loadError()).toMatchObject({ message: 'listener failed' });

    expect(store.retry()).toBe(true);
    await appRef.whenStable();
    expect(store.loadError()).toBeUndefined();
    expect(cloud.watchAll).toHaveBeenCalledTimes(2);
  });

  it('treats a later snapshot as authoritative after an optimistic save', async () => {
    const cloud = cloudRepositoryFake();
    cloud.setAutoSnapshot([]);
    const { store, appRef } = await setupStore({ user: signedInReader, cloud });
    await appRef.whenStable();

    const book: Book = {
      id: 'book',
      title: 'A Book',
      status: 'want-to-read',
      createdAt: 1,
    };
    expect(await store.save(book)).toBe(true);
    expect(store.books()).toEqual([expect.objectContaining({ id: 'book' })]);

    const serverBook: Book = {
      id: 'book',
      title: 'Server title',
      status: 'read',
      createdAt: 1,
      updatedAt: 999,
    };
    cloud.emit([serverBook], { fromCache: false, hasPendingWrites: false });

    expect(store.books()).toEqual([serverBook]);
  });

  it('saves and removes through the local repository when signed out', async () => {
    const auth = { user: signal<AuthUser | null | undefined>(null) };
    const local = repositoryFake();
    const cloud = cloudRepositoryFake();

    const { store, appRef } = await setupStore({ auth, local, cloud });
    await appRef.whenStable();
    const book: Book = { id: 'book', title: 'A Book', status: 'want-to-read', createdAt: 1 };

    expect(await store.save(book)).toBe(true);
    expect(local.put).toHaveBeenCalledTimes(1);
    expect(cloud.put).not.toHaveBeenCalled();
    expect(local.put.mock.calls[0][0].updatedAt).toEqual(expect.any(Number));

    expect(await store.remove(book)).toBe(true);
    await appRef.whenStable();
    expect(local.delete).toHaveBeenCalledWith('book');
    expect(cloud.delete).not.toHaveBeenCalled();
    expect(local.getAll).toHaveBeenCalledTimes(2);
    expect(cloud.watchAll).not.toHaveBeenCalled();
    expect(cloud.getAll).not.toHaveBeenCalled();
  });

  it('saves and removes through the cloud repository when signed in', async () => {
    const auth = { user: signal<AuthUser | null | undefined>(signedInReader) };
    const local = repositoryFake();
    const cloud = cloudRepositoryFake();
    cloud.setAutoSnapshot([]);

    const { store, appRef } = await setupStore({ auth, local, cloud });
    await appRef.whenStable();
    const book: Book = { id: 'book', title: 'A Book', status: 'want-to-read', createdAt: 1 };

    expect(await store.save(book)).toBe(true);
    expect(cloud.put).toHaveBeenCalledTimes(1);
    expect(local.put).not.toHaveBeenCalled();
    expect(cloud.put.mock.calls[0][0].updatedAt).toEqual(expect.any(Number));
    expect(store.books()).toEqual([cloud.put.mock.calls[0][0]]);

    expect(await store.remove(book)).toBe(true);
    expect(cloud.delete).toHaveBeenCalledWith('book');
    expect(local.delete).not.toHaveBeenCalled();
    expect(cloud.watchAll).toHaveBeenCalledTimes(1);
    expect(cloud.getAll).not.toHaveBeenCalled();
    expect(store.books()).toEqual([]);
  });
});
