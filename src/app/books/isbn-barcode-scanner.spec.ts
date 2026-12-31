import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IsbnBarcodeScanner } from './isbn-barcode-scanner';

interface FakeTrack {
  stop: ReturnType<typeof vi.fn>;
}

function createStream(): { stream: MediaStream; tracks: FakeTrack[] } {
  const tracks = [{ stop: vi.fn() }];
  const stream = { getTracks: () => tracks } as unknown as MediaStream;
  return { stream, tracks };
}

function createVideo(
  overrides: {
    play?: () => Promise<void>;
    readyState?: number;
    videoWidth?: number;
  } = {},
) {
  const video = {
    srcObject: null as unknown,
    readyState: overrides.readyState ?? 2,
    videoWidth: overrides.videoWidth ?? 640,
    videoHeight: 480,
    play: vi.fn(overrides.play ?? (async () => {})),
  };
  return { video, element: video as unknown as HTMLVideoElement };
}

function stubMediaDevices(getUserMedia: ReturnType<typeof vi.fn>): void {
  vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
}

function stubBarcodeDetector(results: readonly (readonly string[])[]): {
  detect: ReturnType<typeof vi.fn>;
  constructorOptions: unknown[];
} {
  let callIndex = 0;
  const constructorOptions: unknown[] = [];
  const detectMock = vi.fn(async () => {
    const rawValues = results[Math.min(callIndex, results.length - 1)] ?? [];
    callIndex += 1;
    return rawValues.map((rawValue) => ({ rawValue }));
  });

  class FakeBarcodeDetector {
    static getSupportedFormats = vi.fn(async () => ['ean_13']);
    detect = detectMock;

    constructor(options?: unknown) {
      constructorOptions.push(options);
    }
  }

  vi.stubGlobal('BarcodeDetector', FakeBarcodeDetector);
  return { detect: detectMock, constructorOptions };
}

describe('IsbnBarcodeScanner', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('scans a valid ISBN barcode and stops the camera stream', async () => {
    const { stream, tracks } = createStream();
    const getUserMedia = vi.fn(async () => stream);
    stubMediaDevices(getUserMedia);
    const { detect, constructorOptions } = stubBarcodeDetector([['9780306406157']]);
    const scanner = TestBed.inject(IsbnBarcodeScanner);
    const { video, element } = createVideo();

    expect(getUserMedia).not.toHaveBeenCalled();

    const outcome = await scanner.scan(element, new AbortController().signal);

    expect(outcome).toEqual({ kind: 'scanned', isbn: '9780306406157' });
    expect(getUserMedia).toHaveBeenCalledOnce();
    expect(getUserMedia).toHaveBeenCalledWith({
      audio: false,
      video: { facingMode: { ideal: 'environment' } },
    });
    expect(constructorOptions).toEqual([{ formats: ['ean_13'] }]);
    expect(detect).toHaveBeenCalledWith(element);
    expect(tracks[0].stop).toHaveBeenCalledOnce();
    expect(video.srcObject).toBeNull();
  });

  it('ignores non-ISBN barcodes and keeps scanning until a valid ISBN appears', async () => {
    const { stream } = createStream();
    const getUserMedia = vi.fn(async () => stream);
    stubMediaDevices(getUserMedia);
    stubBarcodeDetector([['4006381333931'], ['9780306406157']]);
    const scanner = TestBed.inject(IsbnBarcodeScanner);
    const { element } = createVideo();

    const outcome = await scanner.scan(element, new AbortController().signal);

    expect(outcome).toEqual({ kind: 'scanned', isbn: '9780306406157' });
  });

  it('maps a denied camera permission to permission-denied', async () => {
    const getUserMedia = vi.fn(async () => {
      throw new DOMException('Permission denied', 'NotAllowedError');
    });
    stubMediaDevices(getUserMedia);
    stubBarcodeDetector([['9780306406157']]);
    const scanner = TestBed.inject(IsbnBarcodeScanner);
    const { video, element } = createVideo();

    await expect(scanner.scan(element, new AbortController().signal)).resolves.toEqual({
      kind: 'permission-denied',
    });
    expect(video.srcObject).toBeNull();
    expect(video.play).not.toHaveBeenCalled();
  });

  it('maps a missing camera to camera-unavailable', async () => {
    const getUserMedia = vi.fn(async () => {
      throw new DOMException('No camera', 'NotFoundError');
    });
    stubMediaDevices(getUserMedia);
    stubBarcodeDetector([['9780306406157']]);
    const scanner = TestBed.inject(IsbnBarcodeScanner);
    const { element } = createVideo();

    await expect(scanner.scan(element, new AbortController().signal)).resolves.toEqual({
      kind: 'camera-unavailable',
    });
  });

  it('returns unsupported without throwing when media devices are unavailable', async () => {
    vi.stubGlobal('navigator', {});
    const scanner = TestBed.inject(IsbnBarcodeScanner);
    const { video, element } = createVideo();

    await expect(scanner.scan(element, new AbortController().signal)).resolves.toEqual({
      kind: 'unsupported',
    });
    expect(video.srcObject).toBeNull();
    expect(video.play).not.toHaveBeenCalled();
  });

  it('returns cancelled before requesting the camera when already aborted', async () => {
    const { stream } = createStream();
    const getUserMedia = vi.fn(async () => stream);
    stubMediaDevices(getUserMedia);
    const scanner = TestBed.inject(IsbnBarcodeScanner);
    const controller = new AbortController();
    controller.abort();
    const { video, element } = createVideo();

    await expect(scanner.scan(element, controller.signal)).resolves.toEqual({ kind: 'cancelled' });
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(video.srcObject).toBeNull();
  });

  it('cancels an active scan and releases the stream when aborted', async () => {
    const { stream, tracks } = createStream();
    const getUserMedia = vi.fn(async () => stream);
    stubMediaDevices(getUserMedia);
    const controller = new AbortController();

    class AbortingBarcodeDetector {
      static getSupportedFormats = vi.fn(async () => ['ean_13']);
      detect = vi.fn(async () => {
        controller.abort();
        return [];
      });
    }
    vi.stubGlobal('BarcodeDetector', AbortingBarcodeDetector);
    const scanner = TestBed.inject(IsbnBarcodeScanner);
    const { video, element } = createVideo();

    const outcome = await scanner.scan(element, controller.signal);

    expect(outcome).toEqual({ kind: 'cancelled' });
    expect(tracks[0].stop).toHaveBeenCalledOnce();
    expect(video.srcObject).toBeNull();
  });

  it('releases the camera stream when video playback fails', async () => {
    const { stream, tracks } = createStream();
    const getUserMedia = vi.fn(async () => stream);
    stubMediaDevices(getUserMedia);
    stubBarcodeDetector([['9780306406157']]);
    const scanner = TestBed.inject(IsbnBarcodeScanner);
    const { video, element } = createVideo({
      play: async () => {
        throw new DOMException('Cannot start playback', 'NotReadableError');
      },
    });

    await expect(scanner.scan(element, new AbortController().signal)).resolves.toEqual({
      kind: 'camera-unavailable',
    });
    expect(tracks[0].stop).toHaveBeenCalledOnce();
    expect(video.srcObject).toBeNull();
  });
});
