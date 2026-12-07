import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  COVER_IMAGE_HARD_MAX_BYTES,
  COVER_IMAGE_MAX_HEIGHT,
  COVER_IMAGE_MAX_WIDTH,
  COVER_IMAGE_TARGET_BYTES,
  CoverImageCompressionError,
  compressCoverImage,
} from './cover-image';

describe('compressCoverImage', () => {
  let bitmap: ImageBitmap;
  let drawImage: ReturnType<typeof vi.fn>;
  let canvasSizes: Array<{ width: number; height: number; quality: number | undefined }>;

  beforeEach(() => {
    bitmap = {
      width: 1200,
      height: 1800,
      close: vi.fn(),
    } as unknown as ImageBitmap;
    drawImage = vi.fn();
    canvasSizes = [];
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => bitmap),
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      drawImage,
    } as unknown as CanvasRenderingContext2D);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('always returns compressed JPEG data within the target and dimension limits', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      this: HTMLCanvasElement,
      callback,
      type,
      quality,
    ) {
      canvasSizes.push({ width: this.width, height: this.height, quality });
      callback(new Blob([new Uint8Array(180 * 1024)], { type }));
    });

    const result = await compressCoverImage(new Blob(['original'], { type: 'image/png' }));

    expect(result).not.toBeInstanceOf(File);
    expect(result.type).toBe('image/jpeg');
    expect(result.size).toBeLessThanOrEqual(COVER_IMAGE_TARGET_BYTES);
    expect(canvasSizes[0]).toMatchObject({
      width: COVER_IMAGE_MAX_WIDTH,
      height: COVER_IMAGE_MAX_HEIGHT,
    });
    expect(bitmap.close).toHaveBeenCalledOnce();
  });

  it('reduces quality before reducing dimensions and preserves the source aspect ratio', async () => {
    bitmap = { ...bitmap, width: 1000, height: 1500 } as ImageBitmap;
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      this: HTMLCanvasElement,
      callback,
      type,
      quality,
    ) {
      canvasSizes.push({ width: this.width, height: this.height, quality });
      const size = Math.ceil(600 * 1024 * (this.width / 600) ** 2 * (quality ?? 1));
      callback(new Blob([new Uint8Array(size)], { type }));
    });

    const result = await compressCoverImage(new Blob(['original']));

    expect(result.size).toBeLessThanOrEqual(COVER_IMAGE_TARGET_BYTES);
    expect(canvasSizes.slice(0, 6).map(({ width, height }) => ({ width, height }))).toEqual(
      Array.from({ length: 6 }, () => ({ width: 600, height: 900 })),
    );
    expect(canvasSizes[6].width).toBeLessThan(600);
    expect(canvasSizes[0]).toMatchObject({ width: 600, height: 900 });
    expect(canvasSizes.at(-1)!.width / canvasSizes.at(-1)!.height).toBeCloseTo(2 / 3, 2);
  });

  it('throws a typed failure rather than returning data above the hard maximum', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      this: HTMLCanvasElement,
      callback,
      type,
    ) {
      canvasSizes.push({ width: this.width, height: this.height, quality: undefined });
      callback(new Blob([new Uint8Array(COVER_IMAGE_HARD_MAX_BYTES + 1)], { type }));
    });

    await expect(compressCoverImage(new Blob(['original']))).rejects.toMatchObject({
      name: 'CoverImageCompressionError',
      failure: 'too-large',
    } satisfies Partial<CoverImageCompressionError>);
    expect(canvasSizes.at(-1)).toMatchObject({ width: 1, height: 1 });
    expect(bitmap.close).toHaveBeenCalledOnce();
  });

  it('accepts a fallback below the hard maximum when the target cannot be reached', async () => {
    const fallback = {
      type: 'image/jpeg',
      size: COVER_IMAGE_TARGET_BYTES + 1,
    } as Blob;
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
      this: HTMLCanvasElement,
      callback,
    ) {
      canvasSizes.push({ width: this.width, height: this.height, quality: undefined });
      callback(fallback);
    });

    const result = await compressCoverImage(new Blob(['original']));

    expect(result).toBe(fallback);
    expect(result.size).toBeLessThanOrEqual(COVER_IMAGE_HARD_MAX_BYTES);
    expect(canvasSizes.at(-1)).toMatchObject({ width: 1, height: 1 });
  });
});
