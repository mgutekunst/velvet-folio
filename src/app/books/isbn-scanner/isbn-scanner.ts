import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { IsbnBarcodeScanner, IsbnScanFailure, IsbnScanOutcome } from '../isbn-barcode-scanner';

type ScannerState = { kind: 'scanning' } | { kind: 'error'; reason: IsbnScanFailure };

@Component({
  selector: 'app-isbn-scanner',
  imports: [TranslocoPipe],
  templateUrl: './isbn-scanner.html',
})
export class IsbnScanner implements AfterViewInit, OnDestroy {
  private readonly scanner = inject(IsbnBarcodeScanner);
  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');
  private controller: AbortController | undefined;

  readonly scanned = output<string>();
  readonly closed = output<void>();

  protected readonly state = signal<ScannerState>({ kind: 'scanning' });

  ngAfterViewInit(): void {
    void this.startScan();
  }

  ngOnDestroy(): void {
    this.controller?.abort();
  }

  protected close(): void {
    this.controller?.abort();
    this.controller = undefined;
    this.closed.emit();
  }

  private async startScan(): Promise<void> {
    const controller = new AbortController();
    this.controller = controller;

    let outcome: IsbnScanOutcome;
    try {
      outcome = await this.scanner.scan(this.video().nativeElement, controller.signal);
    } catch {
      outcome = { kind: 'failed' };
    }

    if (this.controller !== controller || controller.signal.aborted) {
      return;
    }

    switch (outcome.kind) {
      case 'scanned':
        this.scanned.emit(outcome.isbn);
        return;
      case 'cancelled':
        this.closed.emit();
        return;
      default:
        this.state.set({ kind: 'error', reason: outcome.kind });
    }
  }
}
