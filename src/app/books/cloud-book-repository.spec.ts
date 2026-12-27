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
  setDoc: vi.fn(),
  deleteDoc: vi.fn(),
}));

vi.mock('firebase/firestore', () => ({
  Bytes: firestore.Bytes,
  collection: firestore.collection,
  doc: firestore.doc,
  getDocs: firestore.getDocs,
  setDoc: firestore.setDoc,
  deleteDoc: firestore.deleteDoc,
}));

import { Book } from './book';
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
    authState.user = signal<AuthUser | null | undefined>(reader);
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
    firestore.doc.mockImplementation((_db: unknown, ...segments: string[]) =>
      segments.join('/'),
    );
    firestore.getDocs.mockResolvedValue({ docs: [] });
    firestore.setDoc.mockResolvedValue(undefined);
    firestore.deleteDoc.mockResolvedValue(undefined);

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: authState },
        { provide: FIREBASE_LOADER, useValue: loadFirebase },
      ],
    });
    repository = TestBed.inject(CloudBookRepository);
  });

  it('rejects every operation without loading Firebase when signed out', async () => {
    authState.user.set(null);

    await expect(repository.getAll()).rejects.toThrow();
    await expect(repository.put(makeBook())).rejects.toThrow();
    await expect(repository.delete('book-1')).rejects.toThrow();
    expect(loadFirebase).not.toHaveBeenCalled();
  });

  it('rejects operations while auth is still loading', async () => {
    authState.user.set(undefined);

    await expect(repository.getAll()).rejects.toThrow();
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

  it('writes a new cover document before the book advertises it', async () => {
    const events: string[] = [];
    firestore.setDoc.mockImplementation(async (ref: string) => {
      events.push(`set:${ref}`);
    });
    firestore.deleteDoc.mockImplementation(async (ref: string) => {
      events.push(`delete:${ref}`);
    });
    const book = makeBook({
      title: 'With Cover',
      updatedAt: 2000,
      coverImage: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }),
    });
    const before = Date.now();

    await repository.put(book);

    const after = Date.now();
    expect(events).toEqual([
      'set:users/reader-1/covers/book-1',
      'set:users/reader-1/books/book-1',
    ]);
    expect(firestore.Bytes.fromUint8Array).toHaveBeenCalledTimes(1);
    expect(firestore.Bytes.fromUint8Array).toHaveBeenCalledWith(new Uint8Array([1, 2, 3]));
    expect(firestore.deleteDoc).not.toHaveBeenCalled();

    const [coverCall, bookCall] = firestore.setDoc.mock.calls;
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
  });

  it('preserves an existing cloud cover without reading, writing, or deleting the cover document', async () => {
    const events: string[] = [];
    firestore.setDoc.mockImplementation(async (ref: string) => {
      events.push(`set:${ref}`);
    });
    firestore.deleteDoc.mockImplementation(async (ref: string) => {
      events.push(`delete:${ref}`);
    });
    firestore.getDocs.mockRejectedValue(new Error('cover must not be read'));

    await repository.put(makeBook({ hasCover: true, coverUpdatedAt: 4000 }));

    expect(events).toEqual(['set:users/reader-1/books/book-1']);
    expect(firestore.Bytes.fromUint8Array).not.toHaveBeenCalled();
    expect(firestore.getDocs).not.toHaveBeenCalled();
    const bookData = firestore.setDoc.mock.calls[0][1] as Record<string, unknown>;
    expect(bookData).toMatchObject({
      hasCover: true,
      coverUpdatedAt: new Date(4000),
    });

    firestore.setDoc.mockClear();
    await repository.put(makeBook({ hasCover: true }));
    const withoutTimestamp = firestore.setDoc.mock.calls[0][1] as Record<string, unknown>;
    expect(withoutTimestamp).toMatchObject({ hasCover: true });
    expect(withoutTimestamp).not.toHaveProperty('coverUpdatedAt');
    expect(firestore.deleteDoc).not.toHaveBeenCalled();
  });

  it('deletes a stale cover document before writing a book without cover metadata', async () => {
    const events: string[] = [];
    firestore.setDoc.mockImplementation(async (ref: string) => {
      events.push(`set:${ref}`);
    });
    firestore.deleteDoc.mockImplementation(async (ref: string) => {
      events.push(`delete:${ref}`);
    });

    await repository.put(makeBook({ hasCover: false, coverUpdatedAt: 4000 }));

    expect(events).toEqual([
      'delete:users/reader-1/covers/book-1',
      'set:users/reader-1/books/book-1',
    ]);
    expect(firestore.deleteDoc).toHaveBeenCalledWith('users/reader-1/covers/book-1');
    const bookData = firestore.setDoc.mock.calls[0][1] as Record<string, unknown>;
    expect(bookData).not.toHaveProperty('hasCover');
    expect(bookData).not.toHaveProperty('coverUpdatedAt');
  });

  it('deletes both the book and its cover document', async () => {
    const events: string[] = [];
    firestore.deleteDoc.mockImplementation(async (ref: string) => {
      events.push(`delete:${ref}`);
    });

    await repository.delete('book-1');

    expect(events).toEqual([
      'delete:users/reader-1/books/book-1',
      'delete:users/reader-1/covers/book-1',
    ]);
  });

  it('propagates Firestore failures from reads, writes, and deletes', async () => {
    firestore.getDocs.mockRejectedValueOnce(new Error('permission-denied'));
    await expect(repository.getAll()).rejects.toThrow('permission-denied');

    firestore.setDoc.mockRejectedValueOnce(new Error('cover failed'));
    await expect(
      repository.put(makeBook({ coverImage: new Blob(['cover'], { type: 'image/jpeg' }) })),
    ).rejects.toThrow('cover failed');
    expect(firestore.setDoc).toHaveBeenCalledTimes(1);
    expect(firestore.setDoc.mock.calls[0][0]).toBe('users/reader-1/covers/book-1');

    firestore.setDoc.mockRejectedValueOnce(new Error('book failed'));
    await expect(repository.put(makeBook())).rejects.toThrow('book failed');

    firestore.setDoc.mockClear();
    firestore.deleteDoc.mockRejectedValueOnce(new Error('no-cover delete failed'));
    await expect(repository.put(makeBook())).rejects.toThrow('no-cover delete failed');
    expect(firestore.setDoc).not.toHaveBeenCalled();

    firestore.deleteDoc.mockRejectedValueOnce(new Error('delete failed'));
    await expect(repository.delete('book-1')).rejects.toThrow('delete failed');
  });
});
