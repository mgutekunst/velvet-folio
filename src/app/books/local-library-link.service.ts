import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { Book } from './book';
import { CloudBookRepository } from './cloud-book-repository';
import { LocalBookRepository } from './local-book-repository';

export const LINK_OFFER_STORAGE_PREFIX = 'velvet-folio.link-offer-dismissed:';

type LinkStatus = 'idle' | 'linking' | 'error';

@Injectable({ providedIn: 'root' })
export class LocalLibraryLinkService {
  private readonly auth = inject(AuthService);
  private readonly localRepository = inject(LocalBookRepository);
  private readonly cloudRepository = inject(CloudBookRepository);

  private readonly count = signal(0);
  private readonly status = signal<LinkStatus>('idle');
  private readonly dismissed = signal(false);

  readonly localBookCount = computed(() => this.count());
  readonly hasLocalBooks = computed(() => this.count() > 0);
  readonly linking = computed(() => this.status() === 'linking');
  readonly error = computed(() => this.status() === 'error');
  readonly shouldOffer = computed(
    () => !!this.auth.user() && this.count() > 0 && !this.dismissed(),
  );

  constructor() {
    effect((onCleanup) => {
      const uid = this.currentUid();
      let cancelled = false;
      onCleanup(() => {
        cancelled = true;
      });

      this.status.set('idle');
      this.count.set(0);
      this.dismissed.set(uid === null ? false : this.readDismissed(uid));

      if (uid === null) {
        return;
      }

      void this.localRepository.getAll().then(
        (books) => {
          if (!cancelled) {
            this.count.set(books.length);
          }
        },
        () => {
          if (!cancelled) {
            this.count.set(0);
          }
        },
      );
    });
  }

  dismissOffer(): void {
    const uid = this.currentUid();
    if (uid === null) {
      return;
    }
    this.dismissed.set(true);
    this.writeDismissed(uid);
  }

  async linkLocalBooks(): Promise<boolean> {
    const uid = this.currentUid();
    if (uid === null || this.status() === 'linking') {
      return false;
    }

    this.status.set('linking');

    let books: Book[];
    try {
      books = await this.localRepository.getAll();
    } catch {
      this.status.set('error');
      return false;
    }

    if (books.length === 0) {
      this.count.set(0);
      this.status.set('idle');
      return true;
    }

    if (this.currentUid() !== uid) {
      this.status.set('idle');
      return false;
    }

    try {
      await this.cloudRepository.putMany(books);
    } catch {
      this.status.set('error');
      return false;
    }

    if (this.currentUid() !== uid) {
      this.status.set('idle');
      return false;
    }

    try {
      await this.localRepository.clear();
    } catch {
      this.status.set('error');
      return false;
    }

    this.count.set(0);
    this.status.set('idle');
    return true;
  }

  private currentUid(): string | null {
    return this.auth.user()?.uid ?? null;
  }

  private readDismissed(uid: string): boolean {
    try {
      return localStorage.getItem(`${LINK_OFFER_STORAGE_PREFIX}${uid}`) === '1';
    } catch {
      return false;
    }
  }

  private writeDismissed(uid: string): void {
    try {
      localStorage.setItem(`${LINK_OFFER_STORAGE_PREFIX}${uid}`, '1');
    } catch {
      // Storage can be unavailable (private mode); the in-memory dismissal still applies.
    }
  }
}
