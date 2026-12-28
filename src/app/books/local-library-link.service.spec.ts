import { ApplicationRef, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthUser } from '../auth/auth-user';
import { AuthService } from '../auth/auth.service';
import { Book } from './book';
import { CloudBookRepository } from './cloud-book-repository';
import { LocalBookRepository } from './local-book-repository';
import {
  LINK_OFFER_STORAGE_PREFIX,
  LocalLibraryLinkService,
} from './local-library-link.service';

const reader: AuthUser = {
  uid: 'reader-1',
  email: 'reader@example.com',
  emailVerified: true,
  displayName: 'Reader',
  photoURL: null,
  providerIds: ['password'],
};

const secondReader: AuthUser = {
  ...reader,
  uid: 'reader-2',
  email: 'second@example.com',
};

const books: Book[] = [
  { id: 'one', title: 'First', status: 'want-to-read', createdAt: 1 },
  { id: 'two', title: 'Second', status: 'read', createdAt: 2 },
];

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

async function flush(): Promise<void> {
  const appRef = TestBed.inject(ApplicationRef);
  appRef.tick();
  await appRef.whenStable();
  await Promise.resolve();
  await Promise.resolve();
  appRef.tick();
  await Promise.resolve();
}

describe('LocalLibraryLinkService', () => {
  let auth: { user: ReturnType<typeof signal<AuthUser | null | undefined>> };
  let local: {
    getAll: ReturnType<typeof vi.fn>;
    put: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    clear: ReturnType<typeof vi.fn>;
  };
  let cloud: {
    getAll: ReturnType<typeof vi.fn>;
    put: ReturnType<typeof vi.fn>;
    putMany: ReturnType<typeof vi.fn>;
    delete: ReturnType<typeof vi.fn>;
    watchAll: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    localStorage.clear();
    auth = { user: signal<AuthUser | null | undefined>(undefined) };
    local = {
      getAll: vi.fn(async (): Promise<Book[]> => [...books]),
      put: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined),
      clear: vi.fn(async () => undefined),
    };
    cloud = {
      getAll: vi.fn(async (): Promise<Book[]> => []),
      put: vi.fn(async () => undefined),
      putMany: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined),
      watchAll: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: auth },
        { provide: LocalBookRepository, useValue: local },
        { provide: CloudBookRepository, useValue: cloud },
      ],
    });
  });

  afterEach(() => {
    localStorage.clear();
  });

  function createService(): LocalLibraryLinkService {
    return TestBed.inject(LocalLibraryLinkService);
  }

  it('loads local books for a signed-in reader and offers to link them', async () => {
    auth.user.set(reader);
    const service = createService();

    await flush();

    expect(local.getAll).toHaveBeenCalledTimes(1);
    expect(service.localBookCount()).toBe(2);
    expect(service.hasLocalBooks()).toBe(true);
    expect(service.shouldOffer()).toBe(true);
    expect(service.linking()).toBe(false);
    expect(service.error()).toBe(false);
  });

  it('does not load the local library while loading or signed out', async () => {
    const service = createService();
    await flush();
    expect(local.getAll).not.toHaveBeenCalled();
    expect(service.localBookCount()).toBe(0);
    expect(service.shouldOffer()).toBe(false);

    auth.user.set(null);
    await flush();
    expect(local.getAll).not.toHaveBeenCalled();
    expect(service.shouldOffer()).toBe(false);

    auth.user.set(reader);
    await flush();
    expect(local.getAll).toHaveBeenCalledTimes(1);
    expect(service.localBookCount()).toBe(2);
  });

  it('dismisses the offer per uid and offers again to a different uid', async () => {
    auth.user.set(reader);
    const service = createService();
    await flush();

    service.dismissOffer();

    expect(service.shouldOffer()).toBe(false);
    expect(service.hasLocalBooks()).toBe(true);
    expect(localStorage.getItem(`${LINK_OFFER_STORAGE_PREFIX}reader-1`)).toBe('1');

    auth.user.set(secondReader);
    await flush();

    expect(service.shouldOffer()).toBe(true);
    expect(service.localBookCount()).toBe(2);
    expect(localStorage.getItem(`${LINK_OFFER_STORAGE_PREFIX}reader-2`)).toBeNull();
  });

  it('hides the offer on init when this uid already dismissed it', async () => {
    localStorage.setItem(`${LINK_OFFER_STORAGE_PREFIX}reader-1`, '1');
    auth.user.set(reader);
    const service = createService();

    await flush();

    expect(service.shouldOffer()).toBe(false);
    expect(service.localBookCount()).toBe(2);
    expect(service.hasLocalBooks()).toBe(true);
  });

  it('uploads local books, clears them only after the upload resolves, and resets count', async () => {
    const upload = deferred<void>();
    const events: string[] = [];
    cloud.putMany.mockImplementation(() => {
      events.push('putMany');
      return upload.promise;
    });
    local.clear.mockImplementation(async () => {
      events.push('clear');
    });
    auth.user.set(reader);
    const service = createService();
    await flush();

    const result = service.linkLocalBooks();
    await Promise.resolve();
    await Promise.resolve();

    expect(cloud.putMany).toHaveBeenCalledWith(books);
    expect(service.linking()).toBe(true);
    expect(service.localBookCount()).toBe(2);
    expect(local.clear).not.toHaveBeenCalled();

    upload.resolve();
    expect(await result).toBe(true);

    expect(events).toEqual(['putMany', 'clear']);
    expect(local.clear).toHaveBeenCalledTimes(1);
    expect(service.linking()).toBe(false);
    expect(service.error()).toBe(false);
    expect(service.localBookCount()).toBe(0);
    expect(service.hasLocalBooks()).toBe(false);
    expect(service.shouldOffer()).toBe(false);
  });

  it('ignores a second link request while a link is already running', async () => {
    const upload = deferred<void>();
    cloud.putMany.mockReturnValue(upload.promise);
    auth.user.set(reader);
    const service = createService();
    await flush();
    local.getAll.mockClear();

    const first = service.linkLocalBooks();
    await Promise.resolve();
    const second = await service.linkLocalBooks();

    expect(second).toBe(false);
    expect(cloud.putMany).toHaveBeenCalledTimes(1);
    expect(local.getAll).toHaveBeenCalledTimes(1);

    upload.resolve();
    expect(await first).toBe(true);
  });

  it('keeps local books and reports an error when the upload fails, then allows retry', async () => {
    cloud.putMany.mockRejectedValueOnce(new Error('upload failed'));
    auth.user.set(reader);
    const service = createService();
    await flush();

    expect(await service.linkLocalBooks()).toBe(false);

    expect(service.error()).toBe(true);
    expect(service.linking()).toBe(false);
    expect(service.localBookCount()).toBe(2);
    expect(service.hasLocalBooks()).toBe(true);
    expect(local.clear).not.toHaveBeenCalled();

    cloud.putMany.mockResolvedValueOnce(undefined);
    expect(await service.linkLocalBooks()).toBe(true);

    expect(cloud.putMany).toHaveBeenCalledTimes(2);
    expect(local.clear).toHaveBeenCalledTimes(1);
    expect(service.error()).toBe(false);
    expect(service.localBookCount()).toBe(0);
  });

  it('keeps local books and reports an error when clearing fails, then allows retry', async () => {
    local.clear.mockRejectedValueOnce(new Error('clear failed'));
    auth.user.set(reader);
    const service = createService();
    await flush();

    expect(await service.linkLocalBooks()).toBe(false);

    expect(service.error()).toBe(true);
    expect(service.linking()).toBe(false);
    expect(service.localBookCount()).toBe(2);
    expect(service.hasLocalBooks()).toBe(true);

    local.clear.mockResolvedValueOnce(undefined);
    expect(await service.linkLocalBooks()).toBe(true);

    expect(cloud.putMany).toHaveBeenCalledTimes(2);
    expect(service.error()).toBe(false);
    expect(service.localBookCount()).toBe(0);
  });

  it('does not clear local books when the signed-in uid changes during upload', async () => {
    const upload = deferred<void>();
    cloud.putMany.mockReturnValue(upload.promise);
    auth.user.set(reader);
    const service = createService();
    await flush();

    const result = service.linkLocalBooks();
    await Promise.resolve();
    auth.user.set(secondReader);
    await flush();
    upload.resolve();

    expect(await result).toBe(false);
    expect(local.clear).not.toHaveBeenCalled();
    expect(service.linking()).toBe(false);
    expect(service.error()).toBe(false);
  });

  it('returns false when signed out without loading Firebase or touching repositories', async () => {
    auth.user.set(null);
    const service = createService();
    await flush();

    expect(await service.linkLocalBooks()).toBe(false);

    expect(local.getAll).not.toHaveBeenCalled();
    expect(local.clear).not.toHaveBeenCalled();
    expect(cloud.putMany).not.toHaveBeenCalled();
  });

  it('returns true without uploading or clearing when the local library is empty', async () => {
    local.getAll.mockResolvedValue([]);
    auth.user.set(reader);
    const service = createService();
    await flush();

    expect(await service.linkLocalBooks()).toBe(true);

    expect(cloud.putMany).not.toHaveBeenCalled();
    expect(local.clear).not.toHaveBeenCalled();
    expect(service.localBookCount()).toBe(0);
    expect(service.linking()).toBe(false);
  });

  it('treats an unreadable local library as empty on init', async () => {
    local.getAll.mockRejectedValue(new Error('unavailable'));
    auth.user.set(reader);
    const service = createService();

    await flush();

    expect(service.localBookCount()).toBe(0);
    expect(service.shouldOffer()).toBe(false);
  });
});
