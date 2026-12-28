import { Component, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LocalLibraryLinkService } from '../local-library-link.service';

@Component({
  selector: 'app-local-library-offer',
  imports: [TranslocoPipe],
  templateUrl: './local-library-offer.html',
})
export class LocalLibraryOffer {
  protected readonly linker = inject(LocalLibraryLinkService);
}
