import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { AppNavigation } from '../../shared/app-navigation/app-navigation';
import { SiteFooter } from '../../shared/site-footer/site-footer';
import { LEGAL_OPERATOR } from '../legal-info';
import { Impressum } from './impressum';

@Component({ selector: 'app-navigation', template: '' })
class NavigationStub {}

@Component({ selector: 'app-site-footer', template: '' })
class FooterStub {}

const translations = {
  footer: {
    impressum: 'Impressum',
    privacy: 'Datenschutzerklärung',
  },
  legal: {
    updated: 'Stand: Dezember 2026',
    emailLabel: 'E-Mail',
    impressum: {
      eyebrow: 'Rechtliches',
      title: 'Impressum',
      intro: 'Angaben gemäß § 5 DDG.',
      provider: { heading: 'Diensteanbieter' },
      contact: {
        heading: 'Kontakt',
        text: 'Du erreichst uns per E-Mail unter',
      },
      responsible: {
        heading: 'Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV',
      },
      liability: {
        heading: 'Haftung für Inhalte und Links',
        content: 'Wir sind für eigene Inhalte verantwortlich.',
        links: 'Für verlinkte Seiten sind deren Betreiber verantwortlich.',
      },
    },
  },
};

describe('Impressum', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        Impressum,
        TranslocoTestingModule.forRoot({
          langs: { de: translations },
          translocoConfig: {
            availableLangs: ['de'],
            defaultLang: 'de',
          },
        }),
      ],
      providers: [provideRouter([])],
    })
      .overrideComponent(Impressum, {
        remove: { imports: [AppNavigation, SiteFooter] },
        add: { imports: [NavigationStub, FooterStub] },
      })
      .compileComponents();
  });

  it('renders operator details, contact information, and legal sections', () => {
    const fixture = TestBed.createComponent(Impressum);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('main#main-content')).toBeTruthy();
    expect(root.querySelector('h1')?.textContent?.trim()).toBe('Impressum');
    expect(root.textContent).toContain('Angaben gemäß § 5 DDG.');
    expect(root.textContent).toContain('Diensteanbieter');
    expect(root.textContent).toContain(LEGAL_OPERATOR.name);
    expect(root.textContent).toContain('Missenweg 3, 75328 Schömberg');
    expect(root.textContent).toContain(LEGAL_OPERATOR.email);
    expect(root.textContent).toContain('Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV');
    expect(root.textContent).toContain('Haftung für Inhalte und Links');
    expect(root.textContent).toContain('Stand: Dezember 2026');

    const mailLinks = Array.from(root.querySelectorAll('a[href^="mailto:"]'));
    expect(mailLinks.length).toBeGreaterThan(0);
    expect(
      mailLinks.every((link) => link.getAttribute('href') === `mailto:${LEGAL_OPERATOR.email}`),
    ).toBe(true);
  });
});
