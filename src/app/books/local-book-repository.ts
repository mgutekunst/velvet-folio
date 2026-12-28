import { Injectable } from '@angular/core';
import { Book, BookId } from './book';
import { BookRepository } from './book-repository';

const DATABASE_NAME = 'velvet-folio';
const DATABASE_VERSION = 1;
const BOOK_STORE = 'books';

@Injectable({ providedIn: 'root' })
export class LocalBookRepository implements BookRepository {
  private databasePromise?: Promise<IDBDatabase>;

  async getAll(): Promise<Book[]> {
    const database = await this.openDatabase();

    return new Promise<Book[]>((resolve, reject) => {
      const transaction = database.transaction(BOOK_STORE, 'readonly');
      const request = transaction.objectStore(BOOK_STORE).getAll() as IDBRequest<Book[]>;

      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(request.error ?? new Error('Unable to read the book library.'));
      transaction.onabort = () =>
        reject(transaction.error ?? new Error('Unable to read the book library.'));
    });
  }

  async put(book: Book): Promise<void> {
    const database = await this.openDatabase();

    return new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(BOOK_STORE, 'readwrite');
      transaction.objectStore(BOOK_STORE).put(book);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(transaction.error ?? new Error('Unable to save the book.'));
      transaction.onabort = () =>
        reject(transaction.error ?? new Error('Unable to save the book.'));
    });
  }

  async clear(): Promise<void> {
    const database = await this.openDatabase();

    return new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(BOOK_STORE, 'readwrite');
      transaction.objectStore(BOOK_STORE).clear();
      transaction.oncomplete = () => resolve();
      transaction.onerror = () =>
        reject(transaction.error ?? new Error('Unable to clear the local library.'));
      transaction.onabort = () =>
        reject(transaction.error ?? new Error('Unable to clear the local library.'));
    });
  }

  async delete(id: BookId): Promise<void> {
    const database = await this.openDatabase();
    return new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(BOOK_STORE, 'readwrite');
      transaction.objectStore(BOOK_STORE).delete(id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('Unable to delete book'));
      transaction.onabort = () => reject(transaction.error ?? new Error('Unable to delete book'));
    });
  }

  private openDatabase(): Promise<IDBDatabase> {
    if (this.databasePromise) {
      return this.databasePromise;
    }

    if (typeof indexedDB === 'undefined') {
      return Promise.reject(new Error('IndexedDB is unavailable in this browser.'));
    }

    this.databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
      let request: IDBOpenDBRequest;
      let blocked = false;
      try {
        request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      } catch (error) {
        this.databasePromise = undefined;
        reject(error);
        return;
      }

      request.onupgradeneeded = () => {
        const database = request.result;
        if (!database.objectStoreNames.contains(BOOK_STORE)) {
          database.createObjectStore(BOOK_STORE, { keyPath: 'id' });
        }
      };

      request.onsuccess = () => {
        const database = request.result;
        if (blocked) {
          database.close();
          return;
        }
        database.onversionchange = () => {
          database.close();
          this.databasePromise = undefined;
        };
        resolve(database);
      };

      request.onerror = () => {
        this.databasePromise = undefined;
        reject(request.error ?? new Error('Unable to open the book library.'));
      };

      request.onblocked = () => {
        blocked = true;
        this.databasePromise = undefined;
        reject(new Error('The book library is blocked by another open tab.'));
      };
    });

    return this.databasePromise;
  }
}
