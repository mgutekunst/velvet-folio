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
    const uid = this.requireUid();
    const { db } = await this.loadClient();
    const { Bytes, doc, writeBatch } = await import('firebase/firestore');
    const bookRef = doc(db, 'users', uid, 'books', book.id);
    const coverRef = doc(db, 'users', uid, 'covers', book.id);
    const batch = writeBatch(db);

    if (book.coverImage) {
      const now = new Date();
      const bytes = new Uint8Array(await book.coverImage.arrayBuffer());
      const image = Bytes.fromUint8Array(bytes);
      batch.set(coverRef, { image, updatedAt: now });
      batch.set(bookRef, toBookDocument(book, { hasCover: true, coverUpdatedAt: now.getTime() }));
      this.coverStore.remember(book.id, book.coverImage, now.getTime());
      await batch.commit();
      return;
    }

    if (book.hasCover === true) {
      batch.set(
        bookRef,
        toBookDocument(book, {
          hasCover: true,
          ...(book.coverUpdatedAt === undefined ? {} : { coverUpdatedAt: book.coverUpdatedAt }),
        }),
      );
      await batch.commit();
      return;
    }

    batch.delete(coverRef);
    batch.set(bookRef, toBookDocument(book, { hasCover: false }));
    await batch.commit();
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
