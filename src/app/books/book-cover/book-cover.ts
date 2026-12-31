import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { BookCoverStore } from '../book-cover-store';

@Component({
  selector: 'app-book-cover',
  imports: [TranslocoPipe],
  templateUrl: './book-cover.html',
})
export class BookCover {
  readonly url = input<string | undefined>();
  readonly image = input<Blob | undefined>();
  readonly bookId = input<string | undefined>();
  readonly hasCover = input(false);
  readonly coverUpdatedAt = input<number | undefined>();
  readonly title = input.required<string>();
  readonly variant = input<'cover' | 'thumbnail'>('cover');

  private readonly coverStore = inject(BookCoverStore);
  private readonly remoteImage = signal<Blob | undefined>(undefined);
  private readonly imageUrl = signal<string | undefined>(undefined);
  private readonly failedUrl = signal<string | undefined>(undefined);
  protected readonly sourceUrl = computed(() => {
    const imageUrl = this.imageUrl();
    if (imageUrl && imageUrl !== this.failedUrl()) {
      return imageUrl;
    }

    const url = this.url();
    return url && url !== this.failedUrl() ? url : undefined;
  });
  protected readonly imageClass = computed(() =>
    this.variant() === 'thumbnail'
      ? 'size-9 shrink-0 rounded-full border border-outline-variant object-cover'
      : 'h-36 w-24 shrink-0 rounded-lg object-cover shadow-md',
  );
  protected readonly placeholderClass = computed(() =>
    this.variant() === 'thumbnail'
      ? 'grid size-9 shrink-0 place-items-center rounded-full border border-outline-variant bg-primary-fixed text-primary'
      : 'grid h-36 w-24 shrink-0 place-items-center rounded-lg bg-primary-fixed text-primary shadow-md',
  );

  constructor() {
    effect((onCleanup) => {
      const directImage = this.image();
      const bookId = this.bookId();
      const hasCover = this.hasCover();
      const coverUpdatedAt = this.coverUpdatedAt();
      const userId = this.coverStore.userId();

      if (directImage || !hasCover || !bookId || !userId) {
        this.remoteImage.set(undefined);
        return;
      }

      this.remoteImage.set(undefined);
      let cancelled = false;
      onCleanup(() => {
        cancelled = true;
      });
      void this.coverStore.load(bookId, coverUpdatedAt).then((image) => {
        if (!cancelled) {
          this.remoteImage.set(image);
        }
      });
    });

    effect((onCleanup) => {
      const image = this.image() ?? this.remoteImage();
      this.url();
      this.failedUrl.set(undefined);

      if (!image) {
        this.imageUrl.set(undefined);
        return;
      }

      const imageUrl = URL.createObjectURL(image);
      this.imageUrl.set(imageUrl);
      onCleanup(() => {
        URL.revokeObjectURL(imageUrl);
        this.imageUrl.set(undefined);
      });
    });
  }

  protected markFailed(url: string): void {
    this.failedUrl.set(url);
  }
}
