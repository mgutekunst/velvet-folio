import { Book, BookId } from './book';

export interface BookLibrarySnapshot {
  readonly books: Book[];
  readonly fromCache: boolean;
  readonly hasPendingWrites: boolean;
}

export interface BookRepository {
  getAll(): Promise<Book[]>;
  put(book: Book): Promise<void>;
  delete(id: BookId): Promise<void>;
}
