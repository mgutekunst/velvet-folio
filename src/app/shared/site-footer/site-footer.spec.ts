import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { SiteFooter } from './site-footer';

describe('SiteFooter', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        SiteFooter,
        TranslocoTestingModule.forRoot({
          langs: {
            de: {
              footer: {
                label: 'Rechtliche Informationen',
                impressum: 'Impressum',
                privacy: 'Datenschutzerklärung',
                copyright: '© 2026 Velvet Folio',
              },
            },
          },
          translocoConfig: {
            availableLangs: ['de'],
            defaultLang: 'de',
          },
        }),
      ],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('renders an accessible footer navigation with Impressum and privacy links', () => {
    const fixture = TestBed.createComponent(SiteFooter);
    fixture.detectChanges();

    const footer = (fixture.nativeElement as HTMLElement).querySelector('footer')!;
    const nav = footer.querySelector('nav')!;
    const links = Array.from(nav.querySelectorAll('a'));

    expect(nav.getAttribute('aria-label')).toBe('Rechtliche Informationen');
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/impressum', '/datenschutz']);
    expect(links[0].textContent?.trim()).toBe('Impressum');
    expect(links[1].textContent?.trim()).toBe('Datenschutzerklärung');
    expect(footer.textContent).toContain('© 2026 Velvet Folio');
  });
});
