import { Injectable, computed, effect, inject } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { FIREBASE_LOADER } from '../firebase/firebase-loader';

@Injectable({ providedIn: 'root' })
export class BookCoverStore {
  private readonly auth = inject(AuthService);
  private readonly loadClient = inject(FIREBASE_LOADER);
  private readonly cache = new Map<string, Promise<Blob | undefined>>();
  private lastUid: string | null | undefined;

  readonly userId = computed<string | null>(() => this.auth.user()?.uid ?? null);

  constructor() {
    effect(() => {
      const uid = this.userId();
      if (this.lastUid !== undefined && this.lastUid !== uid) {
        this.clear();
      }
      this.lastUid = uid;
    });
  }

  load(bookId: string, coverUpdatedAt?: number): Promise<Blob | undefined> {
    const uid = this.userId();
    if (!uid) {
      return Promise.resolve(undefined);
    }

    const key = this.key(uid, bookId, coverUpdatedAt);
    const cached = this.cache.get(key);
    if (cached) {
      return cached;
    }

    const promise = this.fetchCover(uid, bookId).catch(() => {
      if (this.cache.get(key) === promise) {
        this.cache.delete(key);
      }
      return undefined;
    });
    this.cache.set(key, promise);
    return promise;
  }

  remember(bookId: string, image: Blob, coverUpdatedAt?: number): void {
    const uid = this.userId();
    if (!uid) {
      return;
    }
    this.cache.set(this.key(uid, bookId, coverUpdatedAt), Promise.resolve(image));
  }

  clear(): void {
    this.cache.clear();
  }

  private key(uid: string, bookId: string, coverUpdatedAt?: number): string {
    return `${uid}:${bookId}:${coverUpdatedAt ?? 'none'}`;
  }

  private async fetchCover(uid: string, bookId: string): Promise<Blob | undefined> {
    const { db } = await this.loadClient();
    const { doc, getDoc } = await import('firebase/firestore');
    const snapshot = await getDoc(doc(db, 'users', uid, 'covers', bookId));
    if (!snapshot.exists()) {
      return undefined;
    }

    const data: unknown = snapshot.data();
    if (typeof data !== 'object' || data === null || Array.isArray(data)) {
      return undefined;
    }

    const bytes = toBytes((data as Record<string, unknown>)['image']);
    if (!bytes) {
      return undefined;
    }

    return new Blob([new Uint8Array(bytes)], { type: 'image/jpeg' });
  }
}

function toBytes(value: unknown): Uint8Array | undefined {
  if (value instanceof Uint8Array) {
    return value;
  }
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }

  const toUint8Array = (value as { toUint8Array?: unknown }).toUint8Array;
  if (typeof toUint8Array !== 'function') {
    return undefined;
  }

  try {
    const bytes: unknown = toUint8Array.call(value);
    return bytes instanceof Uint8Array ? bytes : undefined;
  } catch {
    return undefined;
  }
}
