export const COVER_IMAGE_MAX_WIDTH = 600;
export const COVER_IMAGE_MAX_HEIGHT = 900;
export const COVER_IMAGE_TARGET_BYTES = 250 * 1024;
export const COVER_IMAGE_HARD_MAX_BYTES = 500 * 1024;

export type CoverImageFailure = 'invalid-image' | 'unsupported' | 'too-large';

export class CoverImageCompressionError extends Error {
  constructor(readonly failure: CoverImageFailure) {
    super(`Unable to prepare cover image: ${failure}`);
    this.name = 'CoverImageCompressionError';
  }
}

const JPEG_QUALITIES = [0.9, 0.82, 0.74, 0.66, 0.58, 0.5];
const DIMENSION_REDUCTION = 0.85;

export async function compressCoverImage(source: Blob): Promise<Blob> {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') {
    throw new CoverImageCompressionError('unsupported');
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(source);
  } catch {
    throw new CoverImageCompressionError('invalid-image');
  }

  try {
    if (bitmap.width < 1 || bitmap.height < 1) {
      throw new CoverImageCompressionError('invalid-image');
    }

    const scale = Math.min(
      1,
      COVER_IMAGE_MAX_WIDTH / bitmap.width,
      COVER_IMAGE_MAX_HEIGHT / bitmap.height,
    );
    let width = Math.max(1, Math.round(bitmap.width * scale));
    let height = Math.max(1, Math.round(bitmap.height * scale));
    let largestDimension = Math.max(width, height);
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) {
      throw new CoverImageCompressionError('unsupported');
    }
    let smallestUnderHardMax: Blob | undefined;

    while (true) {
      canvas.width = width;
      canvas.height = height;
      context.drawImage(bitmap, 0, 0, width, height);

      for (const quality of JPEG_QUALITIES) {
        const compressed = await new Promise<Blob | null>((resolve) => {
          canvas.toBlob(resolve, 'image/jpeg', quality);
        });
        if (!compressed || compressed.type !== 'image/jpeg') {
          throw new CoverImageCompressionError('unsupported');
        }
        if (compressed.size <= COVER_IMAGE_TARGET_BYTES) {
          return compressed;
        }
        if (
          compressed.size <= COVER_IMAGE_HARD_MAX_BYTES &&
          (!smallestUnderHardMax || compressed.size < smallestUnderHardMax.size)
        ) {
          smallestUnderHardMax = compressed;
        }
      }

      const reducedLargestDimension = Math.max(
        1,
        Math.floor(largestDimension * DIMENSION_REDUCTION),
      );
      const reducedScale = reducedLargestDimension / Math.max(bitmap.width, bitmap.height);
      const reducedWidth = Math.max(1, Math.round(bitmap.width * reducedScale));
      const reducedHeight = Math.max(1, Math.round(bitmap.height * reducedScale));
      if (reducedWidth === width && reducedHeight === height) {
        break;
      }
      largestDimension = reducedLargestDimension;
      width = reducedWidth;
      height = reducedHeight;
    }

    if (smallestUnderHardMax) {
      return smallestUnderHardMax;
    }

    throw new CoverImageCompressionError('too-large');
  } finally {
    bitmap.close();
  }
}
