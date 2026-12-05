import { Injectable, computed, inject, resource } from '@angular/core';
import { Book } from './book';
import { BookRepository } from './book-repository';

@Injectable({ providedIn: 'root' })
export class BookStore {
  private readonly repository = inject(BookRepository);

  readonly booksResource = resource<Book[], boolean>({
    params: () => true,
    loader: () => this.repository.getAll(),
  });
  readonly books = computed(() =>
    this.booksResource.hasValue() ? this.booksResource.value() : [],
  );
  readonly isEmpty = computed(() => this.books().length === 0);

  retry(): boolean {
    return this.booksResource.reload();
  }

  async save(book: Book): Promise<boolean> {
    if (!this.booksResource.hasValue()) {
      return false;
    }

    try {
      await this.repository.put(book);
      this.booksResource.update((books) => {
        const currentBooks = books ?? [];
        const existingIndex = currentBooks.findIndex((entry) => entry.id === book.id);
        if (existingIndex < 0) {
          return [...currentBooks, book];
        }

        return currentBooks.map((entry) => (entry.id === book.id ? book : entry));
      });
      return true;
    } catch {
      return false;
    }
  }
}
