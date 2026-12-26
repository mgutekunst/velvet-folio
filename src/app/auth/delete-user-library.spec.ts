import type { Firestore } from 'firebase/firestore';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const firestore = vi.hoisted(() => ({
  collection: vi.fn(),
  getDocs: vi.fn(),
  writeBatch: vi.fn(),
}));

vi.mock('firebase/firestore', () => ({
  collection: firestore.collection,
  getDocs: firestore.getDocs,
  writeBatch: firestore.writeBatch,
}));

import { DELETE_BATCH_SIZE, deleteUserLibrary } from './delete-user-library';

describe('deleteUserLibrary', () => {
  const db = { name: 'db' } as unknown as Firestore;
  let committedBatches: string[][];

  beforeEach(() => {
    vi.clearAllMocks();
    committedBatches = [];
    firestore.collection.mockImplementation((_db: unknown, ...segments: string[]) =>
      segments.join('/'),
    );
    firestore.getDocs.mockResolvedValue({ docs: [] });
    firestore.writeBatch.mockImplementation(() => {
      const deleted: string[] = [];
      return {
        delete: (ref: string) => {
          deleted.push(ref);
        },
        commit: async () => {
          committedBatches.push([...deleted]);
        },
      };
    });
  });

  it('reads books and covers under the user and deletes them in batches', async () => {
    const snapshots: Record<string, Array<{ ref: string }>> = {
      'users/u1/books': [{ ref: 'book-1' }, { ref: 'book-2' }],
      'users/u1/covers': [{ ref: 'cover-1' }],
    };
    firestore.getDocs.mockImplementation(async (path: string) => ({
      docs: snapshots[path] ?? [],
    }));

    await deleteUserLibrary(db, 'u1');

    expect(firestore.collection.mock.calls).toEqual([
      [db, 'users', 'u1', 'books'],
      [db, 'users', 'u1', 'covers'],
    ]);
    expect(firestore.writeBatch).toHaveBeenCalledTimes(2);
    expect(committedBatches).toEqual([['book-1', 'book-2'], ['cover-1']]);
  });

  it('splits more than 450 documents into commits of at most the batch size', async () => {
    const bookDocs = Array.from({ length: DELETE_BATCH_SIZE + 1 }, (_, index) => ({
      ref: `book-${index}`,
    }));
    firestore.getDocs.mockImplementation(async (path: string) => ({
      docs: path.endsWith('/books') ? bookDocs : [],
    }));

    await deleteUserLibrary(db, 'u1');

    expect(committedBatches).toHaveLength(2);
    expect(committedBatches[0]).toHaveLength(DELETE_BATCH_SIZE);
    expect(committedBatches[1]).toEqual([`book-${DELETE_BATCH_SIZE}`]);
    expect(committedBatches.flat()).toEqual(bookDocs.map((entry) => entry.ref));
  });

  it('creates no batch for empty collections', async () => {
    await deleteUserLibrary(db, 'u1');

    expect(firestore.getDocs).toHaveBeenCalledTimes(2);
    expect(firestore.writeBatch).not.toHaveBeenCalled();
    expect(committedBatches).toEqual([]);
  });
});
