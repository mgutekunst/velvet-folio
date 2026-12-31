import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GUEST_CHOICE_STORAGE_KEY, GuestChoice } from './guest-choice';

describe('GuestChoice', () => {
  beforeEach(() => {
    TestBed.resetTestingModule();
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts signed-out and persists the guest choice until cleared', () => {
    const choice = TestBed.inject(GuestChoice);
    expect(choice.isGuest()).toBe(false);

    choice.choose();

    expect(choice.isGuest()).toBe(true);
    expect(localStorage.getItem(GUEST_CHOICE_STORAGE_KEY)).toBe('1');

    choice.clear();

    expect(choice.isGuest()).toBe(false);
    expect(localStorage.getItem(GUEST_CHOICE_STORAGE_KEY)).toBeNull();
  });

  it('remembers a previously stored guest choice', () => {
    localStorage.setItem(GUEST_CHOICE_STORAGE_KEY, '1');

    const choice = TestBed.inject(GuestChoice);

    expect(choice.isGuest()).toBe(true);
  });

  it('treats other stored values as not chosen', () => {
    localStorage.setItem(GUEST_CHOICE_STORAGE_KEY, 'false');

    expect(TestBed.inject(GuestChoice).isGuest()).toBe(false);
  });

  it('still works in memory when localStorage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });

    const choice = TestBed.inject(GuestChoice);
    expect(choice.isGuest()).toBe(false);

    choice.choose();
    expect(choice.isGuest()).toBe(true);

    choice.clear();
    expect(choice.isGuest()).toBe(false);
  });
});
