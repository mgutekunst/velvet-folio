import { Book, BookId } from './book';

export interface BookRepository {
  getAll(): Promise<Book[]>;
  put(book: Book): Promise<void>;
  delete(id: BookId): Promise<void>;
}
