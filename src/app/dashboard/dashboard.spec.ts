import { TestBed } from '@angular/core/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { Dashboard } from './dashboard';

describe('Dashboard', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        Dashboard,
        TranslocoTestingModule.forRoot({
          langs: {
            de: {
              dashboard: {
                greeting: {
                  title: 'Hallo Nele!',
                  favoriteLabel: 'Nele als Favoritin markieren',
                },
                wishlist: {
                  saved: 'Gemerkt',
                  mark: 'Merken',
                },
              },
            },
            en: {
              dashboard: {
                greeting: {
                  title: 'Hello, Nele!',
                  favoriteLabel: 'Mark Nele as a favorite',
                },
                wishlist: {
                  saved: 'Saved',
                  mark: 'Save',
                },
              },
            },
          },
          translocoConfig: {
            availableLangs: ['de', 'en'],
            defaultLang: 'de',
            reRenderOnLangChange: true,
          },
        }),
      ],
    }).compileComponents();
  });

  it('renders the book-tracker dashboard', () => {
    const fixture = TestBed.createComponent(Dashboard);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Hallo Nele!');
    expect(compiled.querySelectorAll('article')).toHaveLength(3);
  });

  it('updates translated copy when the active language changes', async () => {
    const fixture = TestBed.createComponent(Dashboard);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Hallo Nele!');

    TestBed.inject(TranslocoService).setActiveLang('en');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.querySelector('h1')?.textContent).toContain('Hello, Nele!');
  });

  it('toggles the favorite and wishlist saved states', () => {
    const fixture = TestBed.createComponent(Dashboard);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const favoriteButton = compiled.querySelector<HTMLButtonElement>(
      'button[aria-label="Nele als Favoritin markieren"]',
    );
    const savedButton = compiled.querySelector<HTMLButtonElement>('#wishlist button[aria-pressed]');

    expect(favoriteButton?.getAttribute('aria-pressed')).toBe('true');
    expect(savedButton?.getAttribute('aria-pressed')).toBe('true');

    favoriteButton?.click();
    savedButton?.click();
    fixture.detectChanges();

    expect(favoriteButton?.getAttribute('aria-pressed')).toBe('false');
    expect(savedButton?.getAttribute('aria-pressed')).toBe('false');
    expect(savedButton?.textContent).toContain('Merken');
  });
});
