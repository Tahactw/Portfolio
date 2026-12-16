/**
 * Client-side image pipeline: resize to a sane web size, encode to WebP
 * (JPEG where the browser can't encode WebP), report before/after sizes.
 *
 * EXIF orientation: decoding goes through createImageBitmap / <img>, and
 * per the HTML spec (and all evergreen browsers since ~2020) EXIF
 * orientation is applied during decode — so phone photos land upright
 * without us parsing EXIF ourselves.
 */

export interface ProcessedImage {
  blob: Blob;
  width: number;
  height: number;
  originalBytes: number;
  finalBytes: number;
  ext: 'webp' | 'jpg' | 'gif';
}

const MAX_EDGE = 1920;
const QUALITY = 0.82;
/** Post-compression ceiling, per the content guidelines. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

async function decode(
  file: File,
): Promise<{ source: ImageBitmap | HTMLImageElement; revoke: (() => void) | null }> {
  if ('createImageBitmap' in window) {
    try {
      return { source: await createImageBitmap(file), revoke: null };
    } catch {
      /* fall through to <img> path (some formats/browsers) */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    // Revoke only after the caller has drawn the image: revoking here,
    // before drawImage, is a lifecycle mismatch on the fallback path.
    return { source: img, revoke: () => URL.revokeObjectURL(url) };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

/**
 * Animated images must not go through the canvas: drawImage keeps only the
 * first frame, so an uploaded GIF (or animated WebP) would silently become
 * a static still. Detect them by magic bytes / chunk walk — not by the
 * file name or MIME type, which a renamed file can fake — and pass the
 * original bytes through untouched.
 */
async function animatedPassthroughExt(file: File): Promise<'gif' | 'webp' | null> {
  const head = new Uint8Array(await file.slice(0, 64 * 1024).arrayBuffer());
  const ascii = (from: number, to: number) => String.fromCharCode(...head.subarray(from, to));
  if (head.length >= 6 && (ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a')) return 'gif';
  if (head.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') {
    // Animated WebP is extended-format: the first chunk is VP8X and its
    // flags byte (fixed offset 20) carries the animation bit. Check it
    // directly — walking to ANIM can run past this 64 KB head when a
    // large ICCP profile chunk sits between VP8X and ANIM, which
    // flattened such an upload to a still.
    if (head.length > 20 && ascii(12, 16) === 'VP8X' && (head[20]! & 0x02) !== 0)
      return 'webp';
    // Walk top-level chunks looking for ANIM (the animation chunk).
    let off = 12;
    while (off + 8 <= head.length) {
      const type = ascii(off, off + 4);
      if (type === 'ANIM') return 'webp';
      const size =
        head[off + 4]! | (head[off + 5]! << 8) | (head[off + 6]! << 16) | (head[off + 7]! << 24);
      if (size < 0) break;
      off += 8 + size + (size % 2);
    }
  }
  return null;
}

export async function processImage(file: File): Promise<ProcessedImage> {
  const passthrough = await animatedPassthroughExt(file);
  const { source, revoke } = await decode(file);
  if (passthrough) {
    try {
      const sw = 'width' in source ? source.width : 0;
      const sh = 'height' in source ? source.height : 0;
      if (!sw || !sh) throw new Error('That file could not be read as an image.');
      return {
        blob: file,
        width: sw,
        height: sh,
        originalBytes: file.size,
        finalBytes: file.size,
        ext: passthrough,
      };
    } finally {
      if ('close' in source) source.close();
      revoke?.();
    }
  }
  try {
    const sw = 'width' in source ? source.width : 0;
    const sh = 'height' in source ? source.height : 0;
    if (!sw || !sh) throw new Error('That file could not be read as an image.');

    const scale = Math.min(1, MAX_EDGE / Math.max(sw, sh));
    // Floor at 1px: an extreme aspect ratio (e.g. 1×6000) would otherwise
    // round the short edge to 0 and fail encoding a valid image.
    const w = Math.max(1, Math.round(sw * scale));
    const h = Math.max(1, Math.round(sh * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Your browser could not process the image (no canvas support).');
    ctx.drawImage(source, 0, 0, w, h);

    const tryEncode = (type: string, q: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, q));

    let blob = await tryEncode('image/webp', QUALITY);
    let ext: 'webp' | 'jpg' = 'webp';
    if (!blob || blob.type !== 'image/webp') {
      blob = await tryEncode('image/jpeg', 0.85);
      ext = 'jpg';
    }
    if (!blob) throw new Error('Your browser could not encode the image.');

    return {
      blob,
      width: w,
      height: h,
      originalBytes: file.size,
      finalBytes: blob.size,
      ext,
    };
  } finally {
    if ('close' in source) source.close();
    revoke?.();
  }
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** Collision-safe media filename from a human name. */
export function mediaFilename(baseName: string, ext: string): string {
  const slug =
    baseName
      .toLowerCase()
      .replace(/\.[a-z0-9]+$/i, '')
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'file';
  const stamp = Date.now().toString(36);
  return `${slug}-${stamp}.${ext}`;
}
