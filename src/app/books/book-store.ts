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

    const savedBook = { ...book, updatedAt: Date.now() };
    try {
      await this.repository.put(savedBook);
      this.booksResource.update((books) => {
        const currentBooks = books ?? [];
        const existingIndex = currentBooks.findIndex((entry) => entry.id === savedBook.id);
        if (existingIndex < 0) {
          return [...currentBooks, savedBook];
        }

        return currentBooks.map((entry) => (entry.id === savedBook.id ? savedBook : entry));
      });
      return true;
    } catch {
      return false;
    }
  }

  async remove(book: Book): Promise<boolean> {
    if (!this.booksResource.hasValue()) {
      return false;
    }
    try {
      await this.repository.delete(book.id);
      this.booksResource.reload();
      return true;
    } catch {
      return false;
    }
  }
}
