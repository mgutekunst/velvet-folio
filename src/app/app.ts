import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { RouterOutlet } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
})
export class App {
  private readonly document = inject(DOCUMENT);
  private readonly title = inject(Title);
  private readonly transloco = inject(TranslocoService);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    const language = this.getPreferredLanguage();
    this.document.documentElement.lang = language;
    this.transloco.setActiveLang(language);
    this.transloco
      .selectTranslate('app.title')
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((title) => this.title.setTitle(title));
  }

  private getPreferredLanguage(): 'de' | 'en' {
    const languages =
      typeof navigator === 'undefined'
        ? []
        : navigator.languages.length > 0
          ? navigator.languages
          : [navigator.language];

    return (
      languages
        .map((language) => language.split('-')[0].toLowerCase())
        .find((language): language is 'de' | 'en' => language === 'de' || language === 'en') ?? 'de'
    );
  }
}
