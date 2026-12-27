import { Injectable, inject } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { FIREBASE_LOADER } from '../firebase/firebase-loader';
import { Book, BookId } from './book';
import { BookRepository } from './book-repository';
import { fromBookDocument, toBookDocument } from './book-firestore-mapper';

@Injectable({ providedIn: 'root' })
export class CloudBookRepository implements BookRepository {
  private readonly auth = inject(AuthService);
  private readonly loadClient = inject(FIREBASE_LOADER);

  async getAll(): Promise<Book[]> {
    const uid = this.requireUid();
    const { db } = await this.loadClient();
    const { collection, getDocs } = await import('firebase/firestore');
    const snapshot = await getDocs(collection(db, 'users', uid, 'books'));

    return snapshot.docs
      .map((entry) => fromBookDocument(entry.id, entry.data()))
      .filter((book): book is Book => book !== null);
  }

  async put(book: Book): Promise<void> {
    const uid = this.requireUid();
    const { db } = await this.loadClient();
    const { Bytes, deleteDoc, doc, setDoc } = await import('firebase/firestore');
    const bookRef = doc(db, 'users', uid, 'books', book.id);
    const coverRef = doc(db, 'users', uid, 'covers', book.id);

    if (book.coverImage) {
      const now = new Date();
      const bytes = new Uint8Array(await book.coverImage.arrayBuffer());
      const image = Bytes.fromUint8Array(bytes);
      await setDoc(coverRef, { image, updatedAt: now });
      await setDoc(
        bookRef,
        toBookDocument(book, { hasCover: true, coverUpdatedAt: now.getTime() }),
      );
      return;
    }

    if (book.hasCover === true) {
      await setDoc(
        bookRef,
        toBookDocument(book, {
          hasCover: true,
          ...(book.coverUpdatedAt === undefined
            ? {}
            : { coverUpdatedAt: book.coverUpdatedAt }),
        }),
      );
      return;
    }

    await deleteDoc(coverRef);
    await setDoc(bookRef, toBookDocument(book, { hasCover: false }));
  }

  async delete(id: BookId): Promise<void> {
    const uid = this.requireUid();
    const { db } = await this.loadClient();
    const { deleteDoc, doc } = await import('firebase/firestore');
    await deleteDoc(doc(db, 'users', uid, 'books', id));
    await deleteDoc(doc(db, 'users', uid, 'covers', id));
  }

  private requireUid(): string {
    const uid = this.auth.user()?.uid;
    if (!uid) {
      throw new Error('Sign in to access the cloud library.');
    }
    return uid;
  }
}
