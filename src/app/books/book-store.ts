import { DestroyRef, Injectable, computed, inject, resource, signal } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { NetworkStatus } from '../shared/network-status';
import { Book } from './book';
import { BookLibrarySnapshot } from './book-repository';
import { CloudBookRepository } from './cloud-book-repository';
import { LocalBookRepository } from './local-book-repository';

export type BookSource = { mode: 'local' } | { mode: 'cloud'; uid: string };

export type BookSyncState = 'local' | 'offline' | 'pending' | 'synced' | 'error';

interface CloudMetadata {
  readonly fromCache: boolean;
  readonly hasPendingWrites: boolean;
}

@Injectable({ providedIn: 'root' })
export class BookStore {
  private readonly auth = inject(AuthService);
  private readonly network = inject(NetworkStatus);
  private readonly localRepository = inject(LocalBookRepository);
  private readonly cloudRepository = inject(CloudBookRepository);

  private readonly cloudMetadata = signal<CloudMetadata | undefined>(undefined);
  private readonly cloudListenerError = signal<Error | undefined>(undefined);
  private readonly cloudWriteError = signal<Error | undefined>(undefined);
  private stopActiveWatch: (() => void) | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.stopActiveWatch?.();
      this.stopActiveWatch = undefined;
    });
  }

  private readonly source = computed<BookSource>(() => {
    const user = this.auth.user();
    return user ? { mode: 'cloud', uid: user.uid } : { mode: 'local' };
  });

  private readonly booksResource = resource<Book[], BookSource>({
    params: () => this.source(),
    loader: ({ params, abortSignal }) => this.loadLibrary(params, abortSignal),
  });

  readonly books = computed(() =>
    this.booksResource.hasValue() ? this.booksResource.value() : [],
  );
  readonly isEmpty = computed(() => this.books().length === 0);
  readonly isLoading = computed(() => this.booksResource.isLoading());
  readonly hasValue = computed(() => this.booksResource.hasValue());
  readonly loadError = computed<unknown>(
    () => this.booksResource.error() ?? this.cloudListenerError(),
  );
  readonly syncState = computed<BookSyncState>(() => {
    if (this.source().mode === 'local') {
      return 'local';
    }
    if (!this.network.isOnline()) {
      return 'offline';
    }
    if (this.cloudWriteError()) {
      return 'error';
    }
    const metadata = this.cloudMetadata();
    if (!metadata) {
      return 'pending';
    }
    if (metadata.hasPendingWrites) {
      return 'pending';
    }
    if (metadata.fromCache) {
      return 'offline';
    }
    return 'synced';
  });

  retry(): boolean {
    this.cloudMetadata.set(undefined);
    this.cloudListenerError.set(undefined);
    this.cloudWriteError.set(undefined);
    return this.booksResource.reload();
  }

  async save(book: Book): Promise<boolean> {
    if (!this.booksResource.hasValue()) {
      return false;
    }

    const source = this.source();
    const savedBook = { ...book, updatedAt: Date.now() };
    const previous = this.books().find((entry) => entry.id === savedBook.id);
    this.publishUpsert(savedBook);

    if (source.mode === 'local') {
      try {
        await this.localRepository.put(savedBook);
        return true;
      } catch {
        this.rollbackUpsert(savedBook, previous);
        return false;
      }
    }

    this.scheduleCloudWrite(
      source.uid,
      () => this.cloudRepository.put(savedBook),
      () => {
        this.rollbackUpsert(savedBook, previous);
      },
    );
    return true;
  }

  async remove(book: Book): Promise<boolean> {
    if (!this.booksResource.hasValue()) {
      return false;
    }

    const source = this.source();
    const currentBooks = this.books();
    const removedIndex = currentBooks.findIndex((entry) => entry.id === book.id);
    const removedBook = removedIndex >= 0 ? currentBooks[removedIndex] : book;
    this.publishRemove(book.id);

    if (source.mode === 'local') {
      try {
        await this.localRepository.delete(book.id);
        this.booksResource.reload();
        return true;
      } catch {
        this.rollbackRemove(removedBook, removedIndex);
        return false;
      }
    }

    this.scheduleCloudWrite(
      source.uid,
      () => this.cloudRepository.delete(book.id),
      () => {
        this.rollbackRemove(removedBook, removedIndex);
      },
    );
    return true;
  }

  private loadLibrary(source: BookSource, abortSignal: AbortSignal): Promise<Book[]> {
    this.stopActiveWatch?.();
    this.stopActiveWatch = undefined;
    this.cloudMetadata.set(undefined);
    this.cloudListenerError.set(undefined);
    this.cloudWriteError.set(undefined);

    if (source.mode === 'local') {
      return this.localRepository.getAll();
    }

    return this.watchCloudLibrary(source.uid, abortSignal);
  }

  private watchCloudLibrary(uid: string, abortSignal: AbortSignal): Promise<Book[]> {
    return new Promise<Book[]>((resolve, reject) => {
      let settled = false;
      let aborted = abortSignal.aborted;
      let unsubscribe: (() => void) | undefined;

      if (aborted) {
        reject(new Error('The library sync was cancelled.'));
        return;
      }

      const stop = (reason: unknown = new Error('The library sync was cancelled.')) => {
        aborted = true;
        abortSignal.removeEventListener('abort', onAbort);
        if (this.stopActiveWatch === stop) {
          this.stopActiveWatch = undefined;
        }
        const current = unsubscribe;
        unsubscribe = undefined;
        current?.();
        if (!settled) {
          settled = true;
          reject(reason);
        }
      };

      const onAbort = () => stop();
      abortSignal.addEventListener('abort', onAbort, { once: true });

      const handleSnapshot = (snapshot: BookLibrarySnapshot) => {
        if (aborted || abortSignal.aborted) {
          return;
        }
        this.cloudMetadata.set({
          fromCache: snapshot.fromCache,
          hasPendingWrites: snapshot.hasPendingWrites,
        });
        if (!settled) {
          settled = true;
          resolve(snapshot.books);
          return;
        }
        this.booksResource.update(() => snapshot.books);
      };

      const handleError = (error: unknown) => {
        if (aborted || abortSignal.aborted) {
          return;
        }
        if (!settled) {
          stop(error);
          return;
        }
        this.cloudListenerError.set(toError(error));
        stop();
      };

      this.stopActiveWatch = stop;
      try {
        unsubscribe = this.cloudRepository.watchAll(handleSnapshot, handleError);
      } catch (error) {
        stop(error);
        return;
      }

      if (aborted || abortSignal.aborted) {
        stop();
      }
    });
  }

  private scheduleCloudWrite(uid: string, start: () => Promise<void>, rollback: () => void): void {
    this.cloudWriteError.set(undefined);

    let operation: Promise<void>;
    try {
      operation = start();
    } catch (error) {
      operation = Promise.reject(error);
    }

    void operation.catch((error: unknown) => {
      const source = this.source();
      if (source.mode !== 'cloud' || source.uid !== uid) {
        return;
      }
      rollback();
      this.cloudWriteError.set(toError(error));
    });
  }

  private publishUpsert(book: Book): void {
    this.booksResource.update((books = []) => {
      const existingIndex = books.findIndex((entry) => entry.id === book.id);
      if (existingIndex < 0) {
        return [...books, book];
      }
      return books.map((entry) => (entry.id === book.id ? book : entry));
    });
  }

  private publishRemove(id: string): void {
    this.booksResource.update((books = []) => books.filter((entry) => entry.id !== id));
  }

  private rollbackUpsert(book: Book, previous: Book | undefined): void {
    if (!this.booksResource.hasValue()) {
      return;
    }
    this.booksResource.update((books = []) => {
      const index = books.findIndex((entry) => entry.id === book.id);
      if (index < 0 || books[index] !== book) {
        return books;
      }
      if (previous) {
        return books.map((entry) => (entry.id === book.id ? previous : entry));
      }
      return books.filter((entry) => entry.id !== book.id);
    });
  }

  private rollbackRemove(book: Book, index: number): void {
    if (index < 0 || !this.booksResource.hasValue()) {
      return;
    }
    this.booksResource.update((books = []) => {
      if (books.some((entry) => entry.id === book.id)) {
        return books;
      }
      const restored = [...books];
      restored.splice(Math.min(index, restored.length), 0, book);
      return restored;
    });
  }
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}
