import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { beforeEach, describe, expect, it } from 'vitest';
import { BookStore, BookSyncState } from '../book-store';
import { SyncBanner } from './sync-banner';

describe('SyncBanner', () => {
  const syncState = signal<BookSyncState>('local');

  beforeEach(async () => {
    syncState.set('local');
    await TestBed.configureTestingModule({
      imports: [
        SyncBanner,
        TranslocoTestingModule.forRoot({
          langs: {
            en: {
              books: {
                sync: {
                  offline: 'Offline — showing saved books.',
                  pending: 'Syncing changes…',
                  synced: 'All changes synced',
                  error: 'Some changes could not be synced.',
                },
              },
            },
          },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [{ provide: BookStore, useValue: { syncState } }],
    }).compileComponents();
  });

  it('renders nothing for a local library', () => {
    const fixture = TestBed.createComponent(SyncBanner);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent?.trim()).toBe('');
    expect(fixture.nativeElement.querySelector('[role]')).toBeNull();
  });

  it.each([
    ['offline', 'Offline — showing saved books.', 'status', 'cloud_off'],
    ['pending', 'Syncing changes…', 'status', 'sync'],
    ['synced', 'All changes synced', 'status', 'cloud_done'],
    ['error', 'Some changes could not be synced.', 'alert', 'sync_problem'],
  ] as const)('renders the %s state with its copy, role, and icon', (state, copy, role, icon) => {
    syncState.set(state);
    const fixture = TestBed.createComponent(SyncBanner);
    fixture.detectChanges();

    const element = fixture.nativeElement as HTMLElement;
    const banner = element.querySelector(`[role="${role}"]`);
    expect(banner?.textContent).toContain(copy);
    expect(banner?.textContent).toContain(icon);
  });
});
