import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../auth/auth-user';
import { AuthService } from '../auth/auth.service';
import { FIREBASE_LOADER } from '../firebase/firebase-loader';

const firestore = vi.hoisted(() => ({
  Bytes: {
    fromUint8Array: vi.fn((bytes: Uint8Array) => ({ bytes: Array.from(bytes) })),
  },
  collection: vi.fn(),
  doc: vi.fn(),
  getDocs: vi.fn(),
  onSnapshot: vi.fn(),
  writeBatch: vi.fn(),
}));

vi.mock('firebase/firestore', () => ({
  Bytes: firestore.Bytes,
  collection: firestore.collection,
  doc: firestore.doc,
  getDocs: firestore.getDocs,
  onSnapshot: firestore.onSnapshot,
  writeBatch: firestore.writeBatch,
}));

import { Book } from './book';
import { BookCoverStore } from './book-cover-store';
import { CloudBookRepository } from './cloud-book-repository';

const reader: AuthUser = {
  uid: 'reader-1',
  email: 'reader@example.com',
  emailVerified: true,
  displayName: 'Reader',
  photoURL: null,
  providerIds: ['password'],
};

const db = { name: 'db' };
const authState: { user: ReturnType<typeof signal<AuthUser | null | undefined>> } = {
  user: signal<AuthUser | null | undefined>(reader),
};
let loadFirebase: ReturnType<typeof vi.fn>;
let coverStore: {
  remember: ReturnType<typeof vi.fn>;
  load: ReturnType<typeof vi.fn>;
  clear: ReturnType<typeof vi.fn>;
  userId: ReturnType<typeof signal<string | null>>;
};
let events: string[];
let batch: {
  set: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
  commit: ReturnType<typeof vi.fn>;
};

function makeBook(overrides: Partial<Book> = {}): Book {
  return {
    id: 'book-1',
    title: 'A Book',
    status: 'currently-reading',
    totalPages: 200,
    currentPage: 50,
    createdAt: 1000,
    ...overrides,
  };
}

describe('CloudBookRepository', () => {
  let repository: CloudBookRepository;

  beforeEach(() => {
    vi.clearAllMocks();
    events = [];
    batch = {
      set: vi.fn((ref: string) => {
        events.push(`set:${ref}`);
      }),
      delete: vi.fn((ref: string) => {
        events.push(`delete:${ref}`);
      }),
      commit: vi.fn(async () => {
        events.push('commit');
      }),
    };
    authState.user = signal<AuthUser | null | undefined>(reader);
    coverStore = {
      remember: vi.fn(),
      load: vi.fn(),
      clear: vi.fn(),
      userId: signal<string | null>('reader-1'),
    };
    loadFirebase = vi.fn().mockResolvedValue({
      app: { name: 'app' },
      auth: { name: 'auth' },
      db,
    });
    firestore.Bytes.fromUint8Array.mockImplementation((bytes: Uint8Array) => ({
      bytes: Array.from(bytes),
    }));
    firestore.collection.mockImplementation((_db: unknown, ...segments: string[]) =>
      segments.join('/'),
    );
    firestore.doc.mockImplementation((_db: unknown, ...segments: string[]) => segments.join('/'));
    firestore.getDocs.mockResolvedValue({ docs: [] });
    firestore.onSnapshot.mockReset();
    firestore.onSnapshot.mockImplementation(() => vi.fn());
    firestore.writeBatch.mockReturnValue(batch);

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: authState },
        { provide: BookCoverStore, useValue: coverStore },
        { provide: FIREBASE_LOADER, useValue: loadFirebase },
      ],
    });
    repository = TestBed.inject(CloudBookRepository);
  });

  it('rejects every operation without loading Firebase when signed out', async () => {
    authState.user.set(null);

    await expect(repository.getAll()).rejects.toThrow();
    await expect(repository.put(makeBook())).rejects.toThrow();
    await expect(repository.putMany([])).rejects.toThrow();
    await expect(repository.putMany([makeBook()])).rejects.toThrow();
    await expect(repository.delete('book-1')).rejects.toThrow();
    expect(() => repository.watchAll(vi.fn(), vi.fn())).toThrow();
    expect(loadFirebase).not.toHaveBeenCalled();
  });

  it('rejects operations while auth is still loading', async () => {
    authState.user.set(undefined);

    await expect(repository.getAll()).rejects.toThrow();
    expect(() => repository.watchAll(vi.fn(), vi.fn())).toThrow();
    expect(loadFirebase).not.toHaveBeenCalled();
  });

  it('reads the user books collection, maps valid documents, and skips malformed ones', async () => {
    firestore.getDocs.mockResolvedValue({
      docs: [
        {
          id: 'one',
          data: () => ({
            title: 'First',
            status: 'read',
            createdAt: { toMillis: () => 1000 },
            updatedAt: { toMillis: () => 2000 },
            completedAt: { toMillis: () => 3000 },
            hasCover: true,
            coverUpdatedAt: { toMillis: () => 4000 },
          }),
        },
        {
          id: 'invalid',
          data: () => ({ title: '   ', status: 'read', createdAt: { toMillis: () => 1000 } }),
        },
        {
          id: 'two',
          data: () => ({
            title: 'Second',
            coverUrl: 'https://covers.example/two.jpg',
            status: 'want-to-read',
            createdAt: { toMillis: () => 5000 },
          }),
        },
      ],
    });

    const books = await repository.getAll();

    expect(loadFirebase).toHaveBeenCalledTimes(1);
    expect(firestore.collection).toHaveBeenCalledWith(db, 'users', 'reader-1', 'books');
    expect(books).toEqual([
      {
        id: 'one',
        title: 'First',
        status: 'read',
        createdAt: 1000,
        updatedAt: 2000,
        completedAt: 3000,
        hasCover: true,
        coverUpdatedAt: 4000,
      },
      {
        id: 'two',
        title: 'Second',
        coverUrl: 'https://covers.example/two.jpg',
        status: 'want-to-read',
        createdAt: 5000,
      },
    ]);
    expect(books.every((book) => !('coverImage' in book))).toBe(true);
  });

  describe('watchAll', () => {
    it('subscribes to the user books collection and maps snapshot documents and metadata', async () => {
      let next!: (snapshot: unknown) => void;
      const unsubscribeFirestore = vi.fn();
      firestore.onSnapshot.mockImplementation(
        (_ref: unknown, _options: unknown, onNext: (snapshot: unknown) => void) => {
          next = onNext;
          return unsubscribeFirestore;
        },
      );
      const onSnapshot = vi.fn();
      const onError = vi.fn();

      const unsubscribe = repository.watchAll(onSnapshot, onError);
      await vi.waitFor(() => expect(firestore.onSnapshot).toHaveBeenCalledTimes(1));

      expect(firestore.collection).toHaveBeenCalledWith(db, 'users', 'reader-1', 'books');
      expect(firestore.onSnapshot.mock.calls[0][0]).toBe('users/reader-1/books');
      expect(firestore.onSnapshot.mock.calls[0][1]).toEqual({ includeMetadataChanges: true });

      next({
        docs: [
          {
            id: 'one',
            data: () => ({
              title: 'First',
              status: 'read',
              createdAt: { toMillis: () => 1000 },
              hasCover: true,
              coverUpdatedAt: { toMillis: () => 4000 },
            }),
          },
          {
            id: 'invalid',
            data: () => ({ title: ' ', status: 'read', createdAt: { toMillis: () => 1000 } }),
          },
          {
            id: 'two',
            data: () => ({
              title: 'Second',
              status: 'want-to-read',
              createdAt: { toMillis: () => 2000 },
            }),
          },
        ],
        metadata: { fromCache: true, hasPendingWrites: true },
      });

      expect(onSnapshot).toHaveBeenCalledWith({
        books: [
          {
            id: 'one',
            title: 'First',
            status: 'read',
            createdAt: 1000,
            hasCover: true,
            coverUpdatedAt: 4000,
          },
          { id: 'two', title: 'Second', status: 'want-to-read', createdAt: 2000 },
        ],
        fromCache: true,
        hasPendingWrites: true,
      });
      expect(onError).not.toHaveBeenCalled();

      unsubscribe();
      expect(unsubscribeFirestore).toHaveBeenCalledTimes(1);
    });

    it('stops forwarding snapshots and errors after unsubscribe', async () => {
      let next!: (snapshot: unknown) => void;
      let error!: (error: unknown) => void;
      const unsubscribeFirestore = vi.fn();
      firestore.onSnapshot.mockImplementation(
        (
          _ref: unknown,
          _options: unknown,
          onNext: (snapshot: unknown) => void,
          onErr: (error: unknown) => void,
        ) => {
          next = onNext;
          error = onErr;
          return unsubscribeFirestore;
        },
      );
      const onSnapshot = vi.fn();
      const onError = vi.fn();

      const unsubscribe = repository.watchAll(onSnapshot, onError);
      await vi.waitFor(() => expect(firestore.onSnapshot).toHaveBeenCalledTimes(1));
      unsubscribe();

      next({ docs: [], metadata: { fromCache: false, hasPendingWrites: false } });
      error(new Error('late error'));
      expect(onSnapshot).not.toHaveBeenCalled();
      expect(onError).not.toHaveBeenCalled();
    });

    it('forwards listener errors to onError', async () => {
      let error!: (error: unknown) => void;
      firestore.onSnapshot.mockImplementation(
        (
          _ref: unknown,
          _options: unknown,
          _onNext: (snapshot: unknown) => void,
          onErr: (error: unknown) => void,
        ) => {
          error = onErr;
          return vi.fn();
        },
      );
      const onSnapshot = vi.fn();
      const onError = vi.fn();

      repository.watchAll(onSnapshot, onError);
      await vi.waitFor(() => expect(firestore.onSnapshot).toHaveBeenCalledTimes(1));

      const failure = new Error('permission-denied');
      error(failure);
      expect(onError).toHaveBeenCalledWith(failure);
      expect(onSnapshot).not.toHaveBeenCalled();
    });

    it('forwards setup and load failures to onError', async () => {
      const onSnapshot = vi.fn();
      const onError = vi.fn();
      loadFirebase.mockRejectedValueOnce(new Error('offline'));

      repository.watchAll(onSnapshot, onError);
      await vi.waitFor(() => expect(onError).toHaveBeenCalledWith(expect.any(Error)));
      expect(onError.mock.calls[0][0]).toMatchObject({ message: 'offline' });
      expect(firestore.onSnapshot).not.toHaveBeenCalled();
      expect(onSnapshot).not.toHaveBeenCalled();

      onError.mockClear();
      firestore.onSnapshot.mockImplementationOnce(() => {
        throw new Error('subscribe failed');
      });
      repository.watchAll(onSnapshot, onError);
      await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
      expect(onError.mock.calls[0][0]).toMatchObject({ message: 'subscribe failed' });
    });

    it('never subscribes when unsubscribed before setup resolves', async () => {
      let resolveLoad!: (value: unknown) => void;
      loadFirebase.mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveLoad = resolve;
          }),
      );
      const onSnapshot = vi.fn();
      const onError = vi.fn();

      const unsubscribe = repository.watchAll(onSnapshot, onError);
      unsubscribe();
      resolveLoad({ app: { name: 'app' }, auth: { name: 'auth' }, db });
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(firestore.onSnapshot).not.toHaveBeenCalled();
      expect(onSnapshot).not.toHaveBeenCalled();
      expect(onError).not.toHaveBeenCalled();
    });
  });

  it('writes a new cover and book atomically in one batch and remembers the cover', async () => {
    const book = makeBook({
      title: 'With Cover',
      updatedAt: 2000,
      coverImage: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }),
    });
    const before = Date.now();

    await repository.put(book);

    const after = Date.now();
    expect(firestore.writeBatch).toHaveBeenCalledWith(db);
    expect(events).toEqual([
      'set:users/reader-1/covers/book-1',
      'set:users/reader-1/books/book-1',
      'commit',
    ]);
    expect(batch.set).toHaveBeenCalledTimes(2);
    expect(batch.delete).not.toHaveBeenCalled();
    expect(batch.commit).toHaveBeenCalledTimes(1);
    expect(firestore.Bytes.fromUint8Array).toHaveBeenCalledTimes(1);
    expect(firestore.Bytes.fromUint8Array).toHaveBeenCalledWith(new Uint8Array([1, 2, 3]));

    const [coverCall, bookCall] = batch.set.mock.calls;
    expect(coverCall[0]).toBe('users/reader-1/covers/book-1');
    const coverData = coverCall[1] as { image: unknown; updatedAt: Date };
    expect(coverData.image).toEqual({ bytes: [1, 2, 3] });
    expect(coverData.updatedAt).toBeInstanceOf(Date);
    expect(coverData.updatedAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(coverData.updatedAt.getTime()).toBeLessThanOrEqual(after);

    expect(bookCall[0]).toBe('users/reader-1/books/book-1');
    const bookData = bookCall[1] as Record<string, unknown>;
    expect(bookData).toEqual({
      title: 'With Cover',
      status: 'currently-reading',
      totalPages: 200,
      currentPage: 50,
      createdAt: new Date(1000),
      updatedAt: new Date(2000),
      hasCover: true,
      coverUpdatedAt: coverData.updatedAt,
    });
    expect(bookData).not.toHaveProperty('coverImage');

    expect(coverStore.remember).toHaveBeenCalledWith(
      'book-1',
      book.coverImage,
      coverData.updatedAt.getTime(),
    );
    expect(coverStore.remember.mock.invocationCallOrder[0]).toBeLessThan(
      batch.commit.mock.invocationCallOrder[0],
    );
  });

  it('preserves an existing cloud cover without touching the cover document', async () => {
    await repository.put(makeBook({ hasCover: true, coverUpdatedAt: 4000 }));

    expect(events).toEqual(['set:users/reader-1/books/book-1', 'commit']);
    expect(batch.set).toHaveBeenCalledTimes(1);
    expect(batch.delete).not.toHaveBeenCalled();
    expect(firestore.Bytes.fromUint8Array).not.toHaveBeenCalled();
    expect(firestore.getDocs).not.toHaveBeenCalled();
    expect(coverStore.remember).not.toHaveBeenCalled();
    expect(batch.set.mock.calls[0][0]).toBe('users/reader-1/books/book-1');
    const bookData = batch.set.mock.calls[0][1] as Record<string, unknown>;
    expect(bookData).toMatchObject({
      hasCover: true,
      coverUpdatedAt: new Date(4000),
    });

    batch.set.mockClear();
    events = [];
    await repository.put(makeBook({ hasCover: true }));
    expect(events).toEqual(['set:users/reader-1/books/book-1', 'commit']);
    const withoutTimestamp = batch.set.mock.calls[0][1] as Record<string, unknown>;
    expect(withoutTimestamp).toMatchObject({ hasCover: true });
    expect(withoutTimestamp).not.toHaveProperty('coverUpdatedAt');
  });

  it('deletes a stale cover and writes a book without cover metadata in one batch', async () => {
    await repository.put(makeBook({ hasCover: false, coverUpdatedAt: 4000 }));

    expect(events).toEqual([
      'delete:users/reader-1/covers/book-1',
      'set:users/reader-1/books/book-1',
      'commit',
    ]);
    expect(batch.delete).toHaveBeenCalledWith('users/reader-1/covers/book-1');
    expect(batch.set).toHaveBeenCalledTimes(1);
    const bookData = batch.set.mock.calls[0][1] as Record<string, unknown>;
    expect(bookData).not.toHaveProperty('hasCover');
    expect(bookData).not.toHaveProperty('coverUpdatedAt');
    expect(coverStore.remember).not.toHaveBeenCalled();
  });

  describe('putMany', () => {
    it('resolves for an empty list without loading Firebase or writing', async () => {
      await expect(repository.putMany([])).resolves.toBeUndefined();

      expect(loadFirebase).not.toHaveBeenCalled();
      expect(firestore.writeBatch).not.toHaveBeenCalled();
    });

    it('writes covered, preserved-cover, and plain books in one batch', async () => {
      const coverImage = new Blob([new Uint8Array([4, 5, 6])], { type: 'image/jpeg' });
      const covered = makeBook({
        id: 'covered',
        title: 'Covered',
        coverImage,
      });
      const preserved = makeBook({
        id: 'preserved',
        title: 'Preserved',
        hasCover: true,
        coverUpdatedAt: 4000,
      });
      const plain = makeBook({ id: 'plain', title: 'Plain' });

      await repository.putMany([covered, preserved, plain]);

      expect(firestore.writeBatch).toHaveBeenCalledTimes(1);
      expect(events).toEqual([
        'set:users/reader-1/covers/covered',
        'set:users/reader-1/books/covered',
        'set:users/reader-1/books/preserved',
        'delete:users/reader-1/covers/plain',
        'set:users/reader-1/books/plain',
        'commit',
      ]);
      expect(batch.commit).toHaveBeenCalledTimes(1);
      expect(firestore.Bytes.fromUint8Array).toHaveBeenCalledTimes(1);
      expect(coverStore.remember).toHaveBeenCalledTimes(1);
      expect(coverStore.remember).toHaveBeenCalledWith('covered', coverImage, expect.any(Number));
      expect(coverStore.remember.mock.invocationCallOrder[0]).toBeLessThan(
        batch.commit.mock.invocationCallOrder[0],
      );

      const coveredBook = batch.set.mock.calls[1][1] as Record<string, unknown>;
      expect(batch.set.mock.calls[1][0]).toBe('users/reader-1/books/covered');
      expect(coveredBook).toMatchObject({ title: 'Covered', hasCover: true });
      expect(coveredBook['coverUpdatedAt']).toBeInstanceOf(Date);

      const preservedBook = batch.set.mock.calls[2][1] as Record<string, unknown>;
      expect(batch.set.mock.calls[2][0]).toBe('users/reader-1/books/preserved');
      expect(preservedBook).toMatchObject({
        title: 'Preserved',
        hasCover: true,
        coverUpdatedAt: new Date(4000),
      });
      expect(preservedBook).not.toHaveProperty('coverImage');

      const plainBook = batch.set.mock.calls[3][1] as Record<string, unknown>;
      expect(batch.set.mock.calls[3][0]).toBe('users/reader-1/books/plain');
      expect(plainBook).not.toHaveProperty('hasCover');
      expect(plainBook).not.toHaveProperty('coverUpdatedAt');
      expect(batch.delete).toHaveBeenCalledWith('users/reader-1/covers/plain');
    });

    it('splits writes into batches of at most 450 writes and commits sequentially', async () => {
      const batches: Array<{
        set: ReturnType<typeof vi.fn>;
        delete: ReturnType<typeof vi.fn>;
        commit: ReturnType<typeof vi.fn>;
      }> = [];
      firestore.writeBatch.mockImplementation((_db: unknown) => {
        const created = {
          set: vi.fn(),
          delete: vi.fn(),
          commit: vi.fn(async () => {
            events.push(`commit:${batches.indexOf(created)}`);
          }),
        };
        events.push(`batch:${batches.length}`);
        batches.push(created);
        return created;
      });
      const books = Array.from({ length: 226 }, (_, index) =>
        makeBook({
          id: `book-${index}`,
          title: `Book ${index}`,
          coverImage: new Blob([new Uint8Array([index % 256])], { type: 'image/jpeg' }),
        }),
      );

      await repository.putMany(books);

      expect(batches).toHaveLength(2);
      expect(batches[0].set).toHaveBeenCalledTimes(450);
      expect(batches[1].set).toHaveBeenCalledTimes(2);
      expect(batches[0].commit).toHaveBeenCalledTimes(1);
      expect(batches[1].commit).toHaveBeenCalledTimes(1);
      expect(events).toEqual(['batch:0', 'commit:0', 'batch:1', 'commit:1']);
      expect(batches[0].commit.mock.invocationCallOrder[0]).toBeLessThan(
        batches[1].commit.mock.invocationCallOrder[0],
      );
      expect(coverStore.remember).toHaveBeenCalledTimes(226);
    });

    it('rejects when a later batch fails and keeps earlier commits', async () => {
      const batches: Array<{
        set: ReturnType<typeof vi.fn>;
        delete: ReturnType<typeof vi.fn>;
        commit: ReturnType<typeof vi.fn>;
      }> = [];
      firestore.writeBatch.mockImplementation((_db: unknown) => {
        const index = batches.length;
        const created = {
          set: vi.fn(),
          delete: vi.fn(),
          commit: vi.fn(async () => {
            if (index === 1) {
              throw new Error('second batch failed');
            }
          }),
        };
        batches.push(created);
        return created;
      });
      const books = Array.from({ length: 226 }, (_, index) =>
        makeBook({
          id: `book-${index}`,
          coverImage: new Blob([new Uint8Array([1])], { type: 'image/jpeg' }),
        }),
      );

      await expect(repository.putMany(books)).rejects.toThrow('second batch failed');

      expect(batches).toHaveLength(2);
      expect(batches[0].commit).toHaveBeenCalledTimes(1);
      expect(batches[1].commit).toHaveBeenCalledTimes(1);
    });

    it('rejects without writing when any cover conversion fails', async () => {
      const failingCover = new Blob([new Uint8Array([1])], { type: 'image/jpeg' });
      vi.spyOn(failingCover, 'arrayBuffer').mockRejectedValue(new Error('cover read failed'));

      await expect(
        repository.putMany([
          makeBook({ id: 'first', coverImage: new Blob(['ok'], { type: 'image/jpeg' }) }),
          makeBook({ id: 'second', coverImage: failingCover }),
        ]),
      ).rejects.toThrow('cover read failed');

      expect(firestore.writeBatch).not.toHaveBeenCalled();
      expect(coverStore.remember).not.toHaveBeenCalled();
    });
  });

  it('deletes both the book and its cover document in one batch', async () => {
    await repository.delete('book-1');

    expect(events).toEqual([
      'delete:users/reader-1/books/book-1',
      'delete:users/reader-1/covers/book-1',
      'commit',
    ]);
    expect(batch.commit).toHaveBeenCalledTimes(1);
  });

  it('propagates Firestore failures from reads, mapping, writes, and deletes', async () => {
    firestore.getDocs.mockRejectedValueOnce(new Error('permission-denied'));
    await expect(repository.getAll()).rejects.toThrow('permission-denied');

    firestore.Bytes.fromUint8Array.mockImplementationOnce(() => {
      throw new Error('mapping failed');
    });
    await expect(
      repository.put(makeBook({ coverImage: new Blob(['cover'], { type: 'image/jpeg' }) })),
    ).rejects.toThrow('mapping failed');
    expect(batch.commit).not.toHaveBeenCalled();
    expect(coverStore.remember).not.toHaveBeenCalled();

    batch.commit.mockRejectedValueOnce(new Error('cover batch failed'));
    await expect(
      repository.put(makeBook({ coverImage: new Blob(['cover'], { type: 'image/jpeg' }) })),
    ).rejects.toThrow('cover batch failed');

    batch.commit.mockRejectedValueOnce(new Error('preserved cover batch failed'));
    await expect(repository.put(makeBook({ hasCover: true }))).rejects.toThrow(
      'preserved cover batch failed',
    );

    batch.commit.mockRejectedValueOnce(new Error('no-cover batch failed'));
    await expect(repository.put(makeBook())).rejects.toThrow('no-cover batch failed');

    batch.commit.mockRejectedValueOnce(new Error('delete batch failed'));
    await expect(repository.delete('book-1')).rejects.toThrow('delete batch failed');
  });
});
