import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';
import { App } from './app';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        App,
        TranslocoTestingModule.forRoot({
          langs: {
            de: { app: { title: 'Startseite | Velvet Folio' } },
            en: { app: { title: 'Home | Velvet Folio' } },
          },
          translocoConfig: {
            availableLangs: ['de', 'en'],
            defaultLang: 'de',
          },
        }),
      ],
    }).compileComponents();
  });

  it('hosts the dashboard component', () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('app-dashboard')).toBeTruthy();
  });
});
