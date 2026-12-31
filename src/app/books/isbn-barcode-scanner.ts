import { Injectable } from '@angular/core';
import { isValidIsbn, normalizeIsbn } from './book-isbn';

export type IsbnScanFailure = 'permission-denied' | 'camera-unavailable' | 'unsupported' | 'failed';

export type IsbnScanOutcome =
  { kind: 'scanned'; isbn: string } | { kind: 'cancelled' } | { kind: IsbnScanFailure };

interface DetectedBarcode {
  rawValue: string;
}

interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<readonly DetectedBarcode[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: readonly string[] }): BarcodeDetectorLike;
  getSupportedFormats?(): Promise<readonly string[]>;
}

type IsbnDecoder = (video: HTMLVideoElement) => Promise<readonly string[]>;

const SCAN_INTERVAL_MS = 120;

@Injectable({ providedIn: 'root' })
export class IsbnBarcodeScanner {
  async scan(video: HTMLVideoElement, signal: AbortSignal): Promise<IsbnScanOutcome> {
    if (signal.aborted) {
      return { kind: 'cancelled' };
    }

    const mediaDevices = navigator.mediaDevices;
    if (!mediaDevices?.getUserMedia) {
      return { kind: 'unsupported' };
    }

    let stream: MediaStream | undefined;
    try {
      let decode: IsbnDecoder;
      try {
        decode = await createDecoder();
      } catch {
        return { kind: 'failed' };
      }

      if (signal.aborted) {
        return { kind: 'cancelled' };
      }

      try {
        stream = await mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' } },
        });
      } catch (error) {
        return mapMediaError(error);
      }

      if (signal.aborted) {
        return { kind: 'cancelled' };
      }

      video.srcObject = stream;
      try {
        await video.play();
      } catch (error) {
        return signal.aborted ? { kind: 'cancelled' } : mapMediaError(error);
      }

      while (!signal.aborted) {
        if (video.readyState >= 2 && video.videoWidth > 0) {
          const rawValues = await decode(video);
          if (signal.aborted) {
            return { kind: 'cancelled' };
          }
          for (const rawValue of rawValues) {
            const isbn = normalizeIsbn(rawValue);
            if (isValidIsbn(isbn)) {
              return { kind: 'scanned', isbn };
            }
          }
        }

        if (await wait(SCAN_INTERVAL_MS, signal)) {
          return { kind: 'cancelled' };
        }
      }

      return { kind: 'cancelled' };
    } finally {
      if (stream) {
        for (const track of stream.getTracks()) {
          track.stop();
        }
      }
      video.srcObject = null;
    }
  }
}

async function createDecoder(): Promise<IsbnDecoder> {
  const Detector = (globalThis as unknown as { BarcodeDetector?: BarcodeDetectorConstructor })
    .BarcodeDetector;
  if (Detector) {
    let supportsEan13 = true;
    if (typeof Detector.getSupportedFormats === 'function') {
      try {
        supportsEan13 = (await Detector.getSupportedFormats()).includes('ean_13');
      } catch {
        supportsEan13 = false;
      }
    }
    if (supportsEan13) {
      try {
        const detector = new Detector({ formats: ['ean_13'] });
        return async (video) => {
          try {
            const barcodes = await detector.detect(video);
            return barcodes.map((barcode) => barcode.rawValue);
          } catch {
            return [];
          }
        };
      } catch {
        // Fall through to the ZXing decoder when the native detector cannot start.
      }
    }
  }

  const [{ BrowserCodeReader }, { EAN13Reader }] = await Promise.all([
    import('@zxing/browser'),
    import('@zxing/library'),
  ]);
  const reader = new BrowserCodeReader(new EAN13Reader());
  return async (video) => {
    try {
      return [reader.decode(video).getText()];
    } catch {
      return [];
    }
  };
}

function mapMediaError(error: unknown): IsbnScanOutcome {
  const rawName = (error as { name?: unknown } | null | undefined)?.name;
  const name = typeof rawName === 'string' ? rawName : '';
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
    case 'PermissionDeniedError':
      return { kind: 'permission-denied' };
    case 'NotFoundError':
    case 'DevicesNotFoundError':
    case 'OverconstrainedError':
    case 'NotReadableError':
    case 'TrackStartError':
    case 'AbortError':
      return { kind: 'camera-unavailable' };
    default:
      return { kind: 'failed' };
  }
}

function wait(ms: number, signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) {
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    function onAbort(): void {
      clearTimeout(timer);
      resolve(true);
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve(false);
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}
