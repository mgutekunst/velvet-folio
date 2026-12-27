import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class NetworkStatus {
  private readonly online = signal(initialOnline());
  readonly isOnline = computed(() => this.online());

  constructor() {
    if (typeof window === 'undefined') {
      return;
    }

    const setOnline = () => this.online.set(true);
    const setOffline = () => this.online.set(false);
    window.addEventListener('online', setOnline);
    window.addEventListener('offline', setOffline);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('online', setOnline);
      window.removeEventListener('offline', setOffline);
    });
  }
}

function initialOnline(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
    ? navigator.onLine
    : true;
}
