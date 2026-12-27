import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../auth/auth-user';
import { AuthService } from '../auth/auth.service';
import { FIREBASE_LOADER } from '../firebase/firebase-loader';

const firestore = vi.hoisted(() => ({
  doc: vi.fn(),
  getDoc: vi.fn(),
}));

vi.mock('firebase/firestore', () => ({
  doc: firestore.doc,
  getDoc: firestore.getDoc,
}));

import { BookCoverStore } from './book-cover-store';

const reader: AuthUser = {
  uid: 'reader-1',
  email: 'reader@example.com',
  emailVerified: true,
  displayName: 'Reader',
  photoURL: null,
  providerIds: ['password'],
};

const otherReader: AuthUser = {
  ...reader,
  uid: 'reader-2',
  email: 'other@example.com',
};

const db = { name: 'db' };
const authState: { user: ReturnType<typeof signal<AuthUser | null | undefined>> } = {
  user: signal<AuthUser | null | undefined>(reader),
};
let loadFirebase: ReturnType<typeof vi.fn>;
let store: BookCoverStore;

function coverDocument(data: unknown) {
  return {
    exists: () => true,
    data: () => data,
  };
}

describe('BookCoverStore', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authState.user = signal<AuthUser | null | undefined>(reader);
    loadFirebase = vi.fn().mockResolvedValue({
      app: { name: 'app' },
      auth: { name: 'auth' },
      db,
    });
    firestore.doc.mockImplementation((_db: unknown, ...segments: string[]) => segments.join('/'));
    firestore.getDoc.mockResolvedValue(
      coverDocument({ image: new Uint8Array([1, 2, 3]), updatedAt: new Date() }),
    );

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: authState },
        { provide: FIREBASE_LOADER, useValue: loadFirebase },
      ],
    });
    store = TestBed.inject(BookCoverStore);
  });

  it('returns undefined without loading Firebase when signed out or still loading auth', async () => {
    authState.user.set(null);
    await expect(store.load('book-1', 42)).resolves.toBeUndefined();

    authState.user.set(undefined);
    await expect(store.load('book-1', 42)).resolves.toBeUndefined();

    expect(loadFirebase).not.toHaveBeenCalled();
    expect(firestore.getDoc).not.toHaveBeenCalled();
  });

  it('reads the user cover document and returns a JPEG blob', async () => {
    const blob = await store.load('book-1', 42);

    expect(loadFirebase).toHaveBeenCalledTimes(1);
    expect(firestore.doc).toHaveBeenCalledWith(db, 'users', 'reader-1', 'covers', 'book-1');
    expect(blob).toBeInstanceOf(Blob);
    expect(blob?.type).toBe('image/jpeg');
    expect(blob?.size).toBe(3);
  });

  it('accepts cover images that expose toUint8Array()', async () => {
    firestore.getDoc.mockResolvedValue(
      coverDocument({
        image: { toUint8Array: () => new Uint8Array([9, 8]) },
      }),
    );

    const blob = await store.load('book-1');

    expect(blob).toBeInstanceOf(Blob);
    expect(blob?.size).toBe(2);
  });

  it('caches one read per cover version for concurrent and repeat loads', async () => {
    const first = store.load('book-1', 5);
    const second = store.load('book-1', 5);

    expect(second).toBe(first);
    await Promise.all([first, second]);
    await store.load('book-1', 5);

    expect(firestore.getDoc).toHaveBeenCalledTimes(1);
  });

  it('refetches when the cover version changes', async () => {
    await store.load('book-1', 1);
    await store.load('book-1', 2);

    expect(firestore.getDoc).toHaveBeenCalledTimes(2);
  });

  it('uses a remembered cover without reading Firestore', async () => {
    const image = new Blob(['fresh cover'], { type: 'image/jpeg' });

    store.remember('book-1', image, 100);

    await expect(store.load('book-1', 100)).resolves.toBe(image);
    expect(loadFirebase).not.toHaveBeenCalled();
    expect(firestore.getDoc).not.toHaveBeenCalled();
  });

  it('returns undefined for missing or malformed cover documents and caches the missing result', async () => {
    firestore.getDoc
      .mockResolvedValueOnce({ exists: () => false, data: () => undefined })
      .mockResolvedValueOnce(coverDocument(null))
      .mockResolvedValueOnce(coverDocument({ image: 'not-bytes' }))
      .mockResolvedValueOnce(coverDocument({ image: { toUint8Array: () => 'not-bytes' } }))
      .mockResolvedValueOnce(
        coverDocument({
          image: {
            toUint8Array: () => {
              throw new Error('bad');
            },
          },
        }),
      );

    await expect(store.load('missing')).resolves.toBeUndefined();
    await expect(store.load('null')).resolves.toBeUndefined();
    await expect(store.load('string')).resolves.toBeUndefined();
    await expect(store.load('bad-method')).resolves.toBeUndefined();
    await expect(store.load('throws')).resolves.toBeUndefined();

    firestore.getDoc.mockClear();
    firestore.getDoc.mockResolvedValueOnce({ exists: () => false, data: () => undefined });
    await expect(store.load('missing-again')).resolves.toBeUndefined();
    await expect(store.load('missing-again')).resolves.toBeUndefined();
    expect(firestore.getDoc).toHaveBeenCalledTimes(1);
  });

  it('returns undefined after a transient fetch error and retries on the next load', async () => {
    firestore.getDoc
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(coverDocument({ image: new Uint8Array([1]) }));

    await expect(store.load('book-1', 7)).resolves.toBeUndefined();
    const retried = await store.load('book-1', 7);

    expect(firestore.getDoc).toHaveBeenCalledTimes(2);
    expect(retried).toBeInstanceOf(Blob);
    expect(retried?.size).toBe(1);
  });

  it('retries after the Firebase loader fails', async () => {
    loadFirebase
      .mockRejectedValueOnce(new Error('unavailable'))
      .mockResolvedValueOnce({ app: { name: 'app' }, auth: { name: 'auth' }, db });

    await expect(store.load('book-1', 8)).resolves.toBeUndefined();
    const retried = await store.load('book-1', 8);

    expect(loadFirebase).toHaveBeenCalledTimes(2);
    expect(retried).toBeInstanceOf(Blob);
  });

  it('reads the new user path instead of returning the previous account cover', async () => {
    firestore.getDoc.mockImplementation(async (ref: string) =>
      ref.startsWith('users/reader-2/')
        ? coverDocument({ image: new Uint8Array([4, 5]) })
        : coverDocument({ image: new Uint8Array([1, 2, 3]) }),
    );

    const first = await store.load('book-1', 1);
    await TestBed.inject(ApplicationRef).whenStable();
    authState.user.set(otherReader);
    await TestBed.inject(ApplicationRef).whenStable();
    const second = await store.load('book-1', 1);

    expect(store.userId()).toBe('reader-2');
    expect(first?.size).toBe(3);
    expect(second?.size).toBe(2);
    expect(firestore.doc).toHaveBeenCalledWith(db, 'users', 'reader-1', 'covers', 'book-1');
    expect(firestore.doc).toHaveBeenCalledWith(db, 'users', 'reader-2', 'covers', 'book-1');
    expect(firestore.getDoc).toHaveBeenCalledTimes(2);
  });

  it('clears cached covers when the signed-in account changes', async () => {
    await store.load('book-1', 1);
    expect(firestore.getDoc).toHaveBeenCalledTimes(1);

    authState.user.set(otherReader);
    await TestBed.inject(ApplicationRef).whenStable();
    authState.user.set(reader);
    await TestBed.inject(ApplicationRef).whenStable();
    await store.load('book-1', 1);

    expect(firestore.getDoc).toHaveBeenCalledTimes(2);
  });
});
