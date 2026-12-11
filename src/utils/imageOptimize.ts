export const CARD_UPLOAD_MAX_EDGE = 1200;
export const CARD_UPLOAD_WEBP_QUALITY = 0.85;
const ALREADY_COMPACT_WEBP_BYTES = 450 * 1024;

export function computeScaledDimensions(
  width: number,
  height: number,
  maxEdge: number = CARD_UPLOAD_MAX_EDGE
): { width: number; height: number; resized: boolean } {
  if (width <= 0 || height <= 0) {
    return { width, height, resized: false };
  }
  if (width <= maxEdge && height <= maxEdge) {
    return { width, height, resized: false };
  }
  if (width >= height) {
    return {
      width: maxEdge,
      height: Math.max(1, Math.round((height / width) * maxEdge)),
      resized: true,
    };
  }
  return {
    width: Math.max(1, Math.round((width / height) * maxEdge)),
    height: maxEdge,
    resized: true,
  };
}

/**
 * Browser-side pre-upload optimization for collector cards: downscales large
 * images to `CARD_UPLOAD_MAX_EDGE` and encodes to WebP when supported, leaving
 * GIFs (potentially animated) and already-compact WebPs untouched.
 */
export async function optimizeCardImageForUpload(
  file: File,
  maxEdge: number = CARD_UPLOAD_MAX_EDGE,
  quality: number = CARD_UPLOAD_WEBP_QUALITY
): Promise<File> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return file;
  }
  if (file.type === 'image/gif') {
    return file;
  }
  if (typeof createImageBitmap !== 'function') {
    return file;
  }

  let bitmap: ImageBitmap | null = null;
  try {
    bitmap = await createImageBitmap(file);
    const { width, height, resized } = computeScaledDimensions(
      bitmap.width,
      bitmap.height,
      maxEdge
    );

    if (
      !resized &&
      file.type === 'image/webp' &&
      file.size > 0 &&
      file.size <= ALREADY_COMPACT_WEBP_BYTES
    ) {
      return file;
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return file;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/webp', quality);
    });
    if (!blob || blob.type !== 'image/webp') {
      return file;
    }
    if (!resized && blob.size >= file.size) {
      return file;
    }

    const stem = file.name.replace(/\.[^.]+$/, '') || 'card';
    return new File([blob], `${stem}.webp`, {
      type: 'image/webp',
      lastModified: file.lastModified,
    });
  } catch {
    return file;
  } finally {
    bitmap?.close();
  }
}
