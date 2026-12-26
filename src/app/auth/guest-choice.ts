import { Injectable, signal } from '@angular/core';

export const GUEST_CHOICE_STORAGE_KEY = 'velvet-folio.guest-choice';

@Injectable({ providedIn: 'root' })
export class GuestChoice {
  readonly isGuest = signal(this.read());

  choose(): void {
    try {
      localStorage.setItem(GUEST_CHOICE_STORAGE_KEY, '1');
    } catch {
      // Storage can be unavailable (private mode); the in-memory choice still applies.
    }
    this.isGuest.set(true);
  }

  clear(): void {
    try {
      localStorage.removeItem(GUEST_CHOICE_STORAGE_KEY);
    } catch {
      // Ignore storage failures; clearing the in-memory choice is enough.
    }
    this.isGuest.set(false);
  }

  private read(): boolean {
    try {
      return localStorage.getItem(GUEST_CHOICE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }
}
