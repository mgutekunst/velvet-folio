import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NetworkStatus } from './network-status';

describe('NetworkStatus', () => {
  let originalOnLine: PropertyDescriptor | undefined;

  beforeEach(() => {
    originalOnLine = Object.getOwnPropertyDescriptor(window.navigator, 'onLine');
  });

  afterEach(() => {
    if (originalOnLine) {
      Object.defineProperty(window.navigator, 'onLine', originalOnLine);
    } else {
      Reflect.deleteProperty(window.navigator, 'onLine');
    }
    vi.restoreAllMocks();
  });

  function setOnLine(value: boolean): void {
    Object.defineProperty(window.navigator, 'onLine', {
      configurable: true,
      get: () => value,
    });
  }

  it('starts online when navigator reports an online connection', () => {
    setOnLine(true);
    TestBed.configureTestingModule({});
    const status = TestBed.inject(NetworkStatus);

    expect(status.isOnline()).toBe(true);
  });

  it('starts offline when navigator reports no connection', () => {
    setOnLine(false);
    TestBed.configureTestingModule({});
    const status = TestBed.inject(NetworkStatus);

    expect(status.isOnline()).toBe(false);
  });

  it('updates when the browser goes offline and back online', () => {
    setOnLine(true);
    TestBed.configureTestingModule({});
    const status = TestBed.inject(NetworkStatus);

    window.dispatchEvent(new Event('offline'));
    expect(status.isOnline()).toBe(false);

    window.dispatchEvent(new Event('online'));
    expect(status.isOnline()).toBe(true);
  });

  it('removes its window listeners when the service is destroyed', () => {
    setOnLine(true);
    const addListener = vi.spyOn(window, 'addEventListener');
    const removeListener = vi.spyOn(window, 'removeEventListener');
    TestBed.configureTestingModule({});
    TestBed.inject(NetworkStatus);

    expect(addListener).toHaveBeenCalledWith('online', expect.any(Function));
    expect(addListener).toHaveBeenCalledWith('offline', expect.any(Function));

    TestBed.resetTestingModule();

    expect(removeListener).toHaveBeenCalledWith('online', expect.any(Function));
    expect(removeListener).toHaveBeenCalledWith('offline', expect.any(Function));
  });
});
