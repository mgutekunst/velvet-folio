import { Injectable, inject } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { FIREBASE_LOADER } from '../firebase/firebase-loader';
import { Book, BookId } from './book';
import { BookCoverStore } from './book-cover-store';
import { BookLibrarySnapshot, BookRepository } from './book-repository';
import { fromBookDocument, toBookDocument } from './book-firestore-mapper';

@Injectable({ providedIn: 'root' })
export class CloudBookRepository implements BookRepository {
  private readonly auth = inject(AuthService);
  private readonly loadClient = inject(FIREBASE_LOADER);
  private readonly coverStore = inject(BookCoverStore);

  async getAll(): Promise<Book[]> {
    const uid = this.requireUid();
    const { db } = await this.loadClient();
    const { collection, getDocs } = await import('firebase/firestore');
    const snapshot = await getDocs(collection(db, 'users', uid, 'books'));

    return snapshot.docs
      .map((entry) => fromBookDocument(entry.id, entry.data()))
      .filter((book): book is Book => book !== null);
  }

  watchAll(
    onSnapshot: (snapshot: BookLibrarySnapshot) => void,
    onError: (error: unknown) => void,
  ): () => void {
    const uid = this.requireUid();
    let closed = false;
    let unsubscribeFirestore: (() => void) | undefined;

    void (async () => {
      try {
        const { db } = await this.loadClient();
        const { collection, onSnapshot: observe } = await import('firebase/firestore');
        if (closed) {
          return;
        }

        unsubscribeFirestore = observe(
          collection(db, 'users', uid, 'books'),
          { includeMetadataChanges: true },
          (snapshot) => {
            if (closed) {
              return;
            }
            const books = snapshot.docs
              .map((entry) => fromBookDocument(entry.id, entry.data()))
              .filter((book): book is Book => book !== null);
            onSnapshot({
              books,
              fromCache: snapshot.metadata.fromCache,
              hasPendingWrites: snapshot.metadata.hasPendingWrites,
            });
          },
          (error: unknown) => {
            if (closed) {
              return;
            }
            onError(error);
          },
        );
      } catch (error) {
        if (!closed) {
          onError(error);
        }
      }
    })();

    return () => {
      closed = true;
      const unsubscribe = unsubscribeFirestore;
      unsubscribeFirestore = undefined;
      unsubscribe?.();
    };
  }

  async put(book: Book): Promise<void> {
    await this.putMany([book]);
  }

  async putMany(books: Book[]): Promise<void> {
    const uid = this.requireUid();
    if (books.length === 0) {
      return;
    }

    const { db } = await this.loadClient();
    const { Bytes, doc, writeBatch } = await import('firebase/firestore');
    type Batch = ReturnType<typeof writeBatch>;

    interface PreparedBook {
      readonly writes: number;
      readonly apply: (batch: Batch) => void;
      readonly remember?: () => void;
    }

    const prepared: PreparedBook[] = [];
    for (const book of books) {
      const bookRef = doc(db, 'users', uid, 'books', book.id);
      const coverRef = doc(db, 'users', uid, 'covers', book.id);

      if (book.coverImage) {
        const now = new Date();
        const coverUpdatedAt = now.getTime();
        const coverImage = book.coverImage;
        const bytes = new Uint8Array(await coverImage.arrayBuffer());
        const image = Bytes.fromUint8Array(bytes);
        prepared.push({
          writes: 2,
          apply: (batch) => {
            batch.set(coverRef, { image, updatedAt: now });
            batch.set(
              bookRef,
              toBookDocument(book, { hasCover: true, coverUpdatedAt }),
            );
          },
          remember: () => this.coverStore.remember(book.id, coverImage, coverUpdatedAt),
        });
        continue;
      }

      if (book.hasCover === true) {
        const document = toBookDocument(book, {
          hasCover: true,
          ...(book.coverUpdatedAt === undefined ? {} : { coverUpdatedAt: book.coverUpdatedAt }),
        });
        prepared.push({
          writes: 1,
          apply: (batch) => {
            batch.set(bookRef, document);
          },
        });
        continue;
      }

      const document = toBookDocument(book, { hasCover: false });
      prepared.push({
        writes: 2,
        apply: (batch) => {
          batch.delete(coverRef);
          batch.set(bookRef, document);
        },
      });
    }

    const MAX_WRITES_PER_BATCH = 450;
    let batch: Batch | undefined;
    let writesInBatch = 0;
    let pendingRemembers: (() => void)[] = [];

    const commitBatch = async (): Promise<void> => {
      if (!batch) {
        return;
      }
      const current = batch;
      const remembers = pendingRemembers;
      batch = undefined;
      writesInBatch = 0;
      pendingRemembers = [];
      for (const remember of remembers) {
        remember();
      }
      await current.commit();
    };

    for (const entry of prepared) {
      if (batch && writesInBatch + entry.writes > MAX_WRITES_PER_BATCH) {
        await commitBatch();
      }
      batch ??= writeBatch(db);
      entry.apply(batch);
      writesInBatch += entry.writes;
      if (entry.remember) {
        pendingRemembers.push(entry.remember);
      }
    }
    await commitBatch();
  }

  async delete(id: BookId): Promise<void> {
    const uid = this.requireUid();
    const { db } = await this.loadClient();
    const { doc, writeBatch } = await import('firebase/firestore');
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'books', id));
    batch.delete(doc(db, 'users', uid, 'covers', id));
    await batch.commit();
  }

  private requireUid(): string {
    const uid = this.auth.user()?.uid;
    if (!uid) {
      throw new Error('Sign in to access the cloud library.');
    }
    return uid;
  }
}
