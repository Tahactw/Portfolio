/**
 * Responsive image variants — the shared naming contract.
 *
 * Content images live in public/media/ because the admin panel uploads
 * originals there through the GitHub API, so Astro's image pipeline
 * (src/assets only) cannot process them. Instead, variants are generated
 * at build time into dist/ by integrations/responsive-images.mjs (and on
 * the fly by its dev-server middleware), using this naming scheme:
 *
 *   /media/projects/argos-cover.webp
 *     -> /media/projects/argos-cover-360w.webp
 *     -> /media/projects/argos-cover-480w.webp
 *     -> /media/projects/argos-cover-768w.webp
 *     -> /media/projects/argos-cover-1080w.webp
 *     -> /media/projects/argos-cover-1200w.webp
 *     -> /media/projects/argos-cover-1600w.webp
 *
 * 1080 bridges what was a 768->1200 jump: the layout's common
 * device-pixel needs land just over 1000 (cover slot 1072px at 1x,
 * gallery 526px at 2x, home-work 704px at 1.5x, card 341px at 3x),
 * so those visitors fetched the 1200w file for a ~1050px need.
 *
 * Every width is always generated (never enlarged past the original), so
 * a srcset built from these names can never point at a missing file —
 * including for a photo the admin uploaded five minutes ago.
 *
 * This module is plain JS so both the Astro config integration and the
 * TypeScript components can import the same constants.
 */

export const VARIANT_WIDTHS = [360, 480, 768, 1080, 1200, 1600];

const MEDIA_IMAGE_RE = /^\/media\/.+\.(?:webp|jpe?g|png)$/i;

/** True for content-media image paths that get generated variants. */
export function isVariantSource(path) {
  return typeof path === 'string' && MEDIA_IMAGE_RE.test(path);
}

/** "/media/projects/x.jpg" + 768 -> "/media/projects/x-768w.webp" */
export function variantPath(path, width) {
  return path.replace(/\.(?:webp|jpe?g|png)$/i, `-${width}w.webp`);
}
