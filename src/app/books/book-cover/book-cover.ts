import { Component, computed, effect, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

@Component({
  selector: 'app-book-cover',
  imports: [TranslocoPipe],
  templateUrl: './book-cover.html',
})
export class BookCover {
  readonly url = input<string | undefined>();
  readonly image = input<Blob | undefined>();
  readonly title = input.required<string>();
  readonly variant = input<'cover' | 'thumbnail'>('cover');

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
      const image = this.image();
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
