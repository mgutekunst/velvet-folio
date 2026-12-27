import { Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { BookStore, BookSyncState } from '../book-store';

type BannerState = Exclude<BookSyncState, 'local'>;

interface BannerPresentation {
  readonly state: BannerState;
  readonly icon: string;
  readonly role: 'status' | 'alert';
  readonly tone: string;
}

const PRESENTATION: Record<BannerState, Omit<BannerPresentation, 'state'>> = {
  offline: {
    icon: 'cloud_off',
    role: 'status',
    tone: 'border border-outline-variant bg-surface-container text-on-surface-variant',
  },
  pending: {
    icon: 'sync',
    role: 'status',
    tone: 'bg-primary-fixed text-on-primary-fixed',
  },
  synced: {
    icon: 'cloud_done',
    role: 'status',
    tone: 'bg-secondary-container text-on-secondary-container',
  },
  error: {
    icon: 'sync_problem',
    role: 'alert',
    tone: 'bg-error-container text-on-error-container',
  },
};

@Component({
  selector: 'app-sync-banner',
  imports: [TranslocoPipe],
  templateUrl: './sync-banner.html',
})
export class SyncBanner {
  private readonly store = inject(BookStore);

  protected readonly banner = computed<BannerPresentation | null>(() => {
    const state = this.store.syncState();
    if (state === 'local') {
      return null;
    }
    return { state, ...PRESENTATION[state] };
  });
}
