import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { AppNavigation } from '../../shared/app-navigation/app-navigation';
import { SiteFooter } from '../../shared/site-footer/site-footer';
import { LEGAL_OPERATOR } from '../legal-info';
import { PrivacyNotice } from './privacy-notice';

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
    privacy: {
      eyebrow: 'Rechtliches',
      title: 'Datenschutzerklärung',
      intro: 'Diese Datenschutzerklärung informiert dich.',
      controller: {
        heading: '1. Verantwortlicher',
        text: 'Verantwortlich für die Datenverarbeitung ist:',
      },
      data: {
        heading: '2. Welche Daten wir verarbeiten',
        account: {
          title: 'Konto- und Anmeldedaten',
          text: 'E-Mail-Adresse und Firebase-Nutzer-ID.',
        },
        library: {
          title: 'Bibliotheks- und Lesedaten',
          text: 'Titel, Lesestatus und Lesefortschritt.',
        },
        guest: { title: 'Gastdaten', text: 'Bücher bleiben in diesem Browser.' },
        technical: { title: 'Technische Daten', text: 'IP-Adresse und Zeitpunkt.' },
        analytics: {
          title: 'Keine Analyse- oder Trackingdienste',
          text: 'Keine Analysewerkzeuge und keine Tracking-Pixel.',
        },
      },
      purposes: { heading: '3. Zwecke und Rechtsgrundlagen', text: 'Art. 6 DSGVO.' },
      processors: {
        heading: '4. Eingesetzte Drittanbieter und Empfänger',
        intro: 'Wir nutzen Dienste folgender Anbieter:',
        google: {
          title: 'Google (Firebase, Google Sign-In, Google Books, Google Fonts)',
          text: 'Firebase Authentication und Cloud Firestore.',
          link: 'Datenschutzerklärung von Google',
        },
        cloudflare: {
          title: 'Cloudflare (Hosting und Serverfunktionen)',
          text: 'Cloudflare Pages und Pages Functions.',
          link: 'Datenschutzerklärung von Cloudflare',
        },
        transfer: { title: 'Übermittlung in Drittstaaten', text: 'USA.' },
        sharing: { title: 'Weitergabe', text: 'Nur an die genannten Anbieter.' },
      },
      cookies: {
        heading: '5. Cookies, Browser-Speicher und Einwilligung',
        text: 'Keine optionalen Cookies und keine Einwilligung für Analytics erforderlich.',
      },
      retention: {
        heading: '6. Speicherdauer und Löschung',
        account: {
          title: 'Konto und synchronisierte Bibliothek',
          text: 'Gespeichert bis zur Kontolöschung.',
        },
        guest: { title: 'Gastdaten', text: 'Bis die Browserdaten gelöscht werden.' },
        logs: { title: 'Technische Logs', text: 'Nur so lange wie erforderlich.' },
      },
      rights: {
        heading: '7. Deine Rechte',
        text: 'Auskunft, Berichtigung, Löschung und Widerspruch.',
      },
      security: { heading: '8. Datensicherheit', text: 'HTTPS und Firestore-Regeln.' },
      changes: { heading: '9. Änderungen dieser Datenschutzerklärung', text: 'Aktuelle Fassung.' },
    },
  },
};

describe('PrivacyNotice', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        PrivacyNotice,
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
      .overrideComponent(PrivacyNotice, {
        remove: { imports: [AppNavigation, SiteFooter] },
        add: { imports: [NavigationStub, FooterStub] },
      })
      .compileComponents();
  });

  it('renders account, reading, analytics, processor, cookie, and deletion information', () => {
    const fixture = TestBed.createComponent(PrivacyNotice);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('main#main-content')).toBeTruthy();
    expect(root.querySelector('h1')?.textContent?.trim()).toBe('Datenschutzerklärung');
    expect(root.textContent).toContain(LEGAL_OPERATOR.name);
    expect(root.textContent).toContain('Missenweg 3, 75328 Schömberg');
    expect(root.textContent).toContain(LEGAL_OPERATOR.email);
    expect(root.textContent).toContain('Konto- und Anmeldedaten');
    expect(root.textContent).toContain('Bibliotheks- und Lesedaten');
    expect(root.textContent).toContain('Keine Analyse- oder Trackingdienste');
    expect(root.textContent).toContain(
      'Google (Firebase, Google Sign-In, Google Books, Google Fonts)',
    );
    expect(root.textContent).toContain('Cloudflare (Hosting und Serverfunktionen)');
    expect(root.textContent).toContain('Cookies, Browser-Speicher und Einwilligung');
    expect(root.textContent).toContain('Speicherdauer und Löschung');
    expect(root.textContent).toContain('Gespeichert bis zur Kontolöschung.');
    expect(root.textContent).toContain('Stand: Dezember 2026');

    const externalLinks = Array.from(root.querySelectorAll('a[target="_blank"]'));
    expect(externalLinks.map((link) => link.getAttribute('href'))).toEqual([
      'https://policies.google.com/privacy',
      'https://www.cloudflare.com/privacypolicy/',
    ]);
    expect(externalLinks.every((link) => link.getAttribute('rel') === 'noopener noreferrer')).toBe(
      true,
    );
  });
});
