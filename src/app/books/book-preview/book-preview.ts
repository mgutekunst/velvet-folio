import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { Book, getProgress } from '../book';
import { BookCover } from '../book-cover/book-cover';

@Component({
  selector: 'app-book-preview',
  imports: [BookCover, RouterLink, TranslocoPipe],
  templateUrl: './book-preview.html',
})
export class BookPreview {
  readonly book = input.required<Book>();
  readonly showProgress = input(false);

  protected getProgress(book: Book): number | undefined {
    return getProgress(book);
  }

  protected missingProgressKey(): string | undefined {
    const book = this.book();
    if (book.status !== 'currently-reading') {
      return undefined;
    }
    if (book.totalPages === undefined) {
      return 'books.progressHint.missingTotal';
    }
    if (book.currentPage === undefined) {
      return 'books.progressHint.missingCurrent';
    }
    return undefined;
  }
}
