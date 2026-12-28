import { WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { provideTranslocoMessageformat } from '@jsverse/transloco-messageformat';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocalLibraryLinkService } from '../local-library-link.service';
import { LocalLibraryOffer } from './local-library-offer';

const translation = {
  books: {
    link: {
      title: '{count, plural, one {# book is saved on this device} other {# books are saved on this device}}',
      description:
        'Add them to your account to sync them across your devices. They stay in this browser until the transfer finishes.',
      add: 'Add to account',
      adding: 'Adding books…',
      dismiss: 'Not now',
      error:
        'Your local books could not be added. They are still on this device; please try again.',
    },
  },
};

interface FakeLinker {
  shouldOffer: WritableSignal<boolean>;
  localBookCount: WritableSignal<number>;
  linking: WritableSignal<boolean>;
  error: WritableSignal<boolean>;
  linkLocalBooks: ReturnType<typeof vi.fn>;
  dismissOffer: ReturnType<typeof vi.fn>;
}

function buttonByText(root: HTMLElement, text: string): HTMLButtonElement {
  const button = Array.from(root.querySelectorAll('button')).find((candidate) =>
    candidate.textContent?.replace(/\s+/g, ' ').trim().includes(text),
  );
  if (!button) {
    throw new Error(`No button containing "${text}"`);
  }
  return button;
}

describe('LocalLibraryOffer', () => {
  let linker: FakeLinker;

  beforeEach(async () => {
    linker = {
      shouldOffer: signal(false),
      localBookCount: signal(0),
      linking: signal(false),
      error: signal(false),
      linkLocalBooks: vi.fn(async () => true),
      dismissOffer: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [
        LocalLibraryOffer,
        TranslocoTestingModule.forRoot({
          langs: { en: translation },
          translocoConfig: { availableLangs: ['en'], defaultLang: 'en' },
        }),
      ],
      providers: [
        { provide: LocalLibraryLinkService, useValue: linker },
        provideTranslocoMessageformat({ locales: ['en'] }),
      ],
    }).compileComponents();
  });

  function create(): HTMLElement {
    const fixture = TestBed.createComponent(LocalLibraryOffer);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('renders nothing when the offer is not shown', () => {
    const root = create();

    expect(root.querySelector('aside')).toBeNull();
    expect(root.textContent?.trim()).toBe('');
  });

  it('shows the title with count, description, icon, and actions', () => {
    linker.shouldOffer.set(true);
    linker.localBookCount.set(3);
    const root = create();
    const offer = root.querySelector('aside[role="region"]');

    expect(offer).toBeTruthy();
    expect(offer?.getAttribute('aria-labelledby')).toBe('local-library-offer-title');
    const title = root.querySelector('#local-library-offer-title');
    expect(title?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      '3 books are saved on this device',
    );
    expect(root.textContent).toContain(
      'Add them to your account to sync them across your devices. They stay in this browser until the transfer finishes.',
    );
    expect(root.textContent).toContain('library_add');
    expect(buttonByText(root, 'Add to account')).toBeTruthy();
    expect(buttonByText(root, 'Not now')).toBeTruthy();

    linker.localBookCount.set(1);
    const singularFixture = TestBed.createComponent(LocalLibraryOffer);
    singularFixture.detectChanges();
    expect(
      (singularFixture.nativeElement as HTMLElement)
        .querySelector('#local-library-offer-title')
        ?.textContent?.replace(/\s+/g, ' ')
        .trim(),
    ).toBe('1 book is saved on this device');
  });

  it('links local books when the primary action is clicked', () => {
    linker.shouldOffer.set(true);
    linker.localBookCount.set(2);
    const root = create();

    buttonByText(root, 'Add to account').click();

    expect(linker.linkLocalBooks).toHaveBeenCalledTimes(1);
  });

  it('dismisses the offer when the secondary action is clicked', () => {
    linker.shouldOffer.set(true);
    linker.localBookCount.set(2);
    const root = create();

    buttonByText(root, 'Not now').click();

    expect(linker.dismissOffer).toHaveBeenCalledTimes(1);
  });

  it('shows progress and disables both actions while linking', () => {
    linker.shouldOffer.set(true);
    linker.localBookCount.set(2);
    linker.linking.set(true);
    const root = create();

    expect(buttonByText(root, 'Adding books…').disabled).toBe(true);
    expect(buttonByText(root, 'Not now').disabled).toBe(true);
    expect(root.querySelector('[role="alert"]')).toBeNull();
  });

  it('shows an alert when linking failed', () => {
    linker.shouldOffer.set(true);
    linker.localBookCount.set(2);
    linker.error.set(true);
    const root = create();

    const alert = root.querySelector('[role="alert"]');
    expect(alert?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Your local books could not be added. They are still on this device; please try again.',
    );
    expect(buttonByText(root, 'Add to account').disabled).toBe(false);
  });
});
