import { Injectable, computed, inject, resource } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { Book } from './book';
import { BookRepository } from './book-repository';
import { CloudBookRepository } from './cloud-book-repository';
import { LocalBookRepository } from './local-book-repository';

type BookSource = { mode: 'local' } | { mode: 'cloud'; uid: string };

@Injectable({ providedIn: 'root' })
export class BookStore {
  private readonly auth = inject(AuthService);
  private readonly localRepository = inject(LocalBookRepository);
  private readonly cloudRepository = inject(CloudBookRepository);

  private readonly source = computed<BookSource>(() => {
    const user = this.auth.user();
    return user ? { mode: 'cloud', uid: user.uid } : { mode: 'local' };
  });

  readonly booksResource = resource<Book[], BookSource>({
    params: () => this.source(),
    loader: ({ params }) => this.repositoryFor(params).getAll(),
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

    const repository = this.repositoryFor(this.source());
    const savedBook = { ...book, updatedAt: Date.now() };
    try {
      await repository.put(savedBook);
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
    const repository = this.repositoryFor(this.source());
    try {
      await repository.delete(book.id);
      this.booksResource.reload();
      return true;
    } catch {
      return false;
    }
  }

  private repositoryFor(source: BookSource): BookRepository {
    return source.mode === 'cloud' ? this.cloudRepository : this.localRepository;
  }
}
