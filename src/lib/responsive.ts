/**
 * srcset/sizes for content-media images. Variants are generated at build
 * time (see integrations/responsive-images.mjs); this only builds the
 * attribute values. Non-media paths (external URLs, blob previews) get
 * no srcset and render exactly as before.
 */
import { VARIANT_WIDTHS, isVariantSource, variantPath } from './image-variants.mjs';
import { stripBase, withBase } from './paths';

export function responsiveSrcSet(path: string): string | undefined {
  // Variant names derive from the stored base-relative form; a
  // base-prefixed reference renders through withBase but would fail
  // isVariantSource and silently lose its srcset.
  const stripped = stripBase(path);
  // paths.ts preserves ?query/#hash suffixes (cache-busting); the
  // variant regex anchors on the extension, so split the suffix off
  // before matching or a suffixed cover silently loses its srcset
  // and mobile downloads the full-size original. Re-attach it so
  // cache-busting propagates to the variants too.
  const cut = stripped.search(/[?#]/);
  const rel = cut === -1 ? stripped : stripped.slice(0, cut);
  const suffix = cut === -1 ? '' : stripped.slice(cut);
  if (!isVariantSource(rel)) return undefined;
  return VARIANT_WIDTHS.map((w) => `${withBase(variantPath(rel, w))}${suffix} ${w}w`).join(', ');
}

/*
 * Slot widths derived from the layout: .wrap is max 72rem with
 * clamp(1.25rem, 4vw, 2.5rem) inline padding, so content tops out at
 * 1072px once the viewport reaches 1232px.
 */

/** Project/certificate cards: 1 col, 2 from 640px, 3 from 1024px. */
export const CARD_SIZES =
  '(min-width: 1232px) 341px, (min-width: 1024px) calc((100vw - 8rem) / 3), ' +
  '(min-width: 640px) calc((100vw - 6.5rem) / 2), calc(100vw - 2.5rem)';

/** Full content width: project cover, model poster. */
export const COVER_SIZES =
  '(min-width: 1232px) 1072px, (min-width: 1000px) calc(100vw - 5rem), calc(100vw - 2.5rem)';

/** Project gallery figures: 2 cols from 640px. */
export const GALLERY_SIZES =
  '(min-width: 1232px) 526px, (min-width: 640px) calc((100vw - 6.25rem) / 2), ' +
  'calc(100vw - 2.5rem)';

/** Markdown prose images: .ref-project__body caps at 760px inside the
 *  ref-page main padding (clamp 20-48px); the About bio column is
 *  narrower (65ch), so this only ever over-estimates there. */
export const PROSE_SIZES = '(min-width: 856px) 760px, calc(100vw - 2.5rem)';

/** About portrait: the 1fr column of a 2fr/1fr grid from 1024px. */
export const PORTRAIT_SIZES =
  '(min-width: 1232px) 336px, (min-width: 1024px) calc((100vw - 9rem) / 3), ' +
  'calc(100vw - 2.5rem)';

/** Homepage work cards: single column, max 760px, 28px card padding. */
export const HOME_WORK_SIZES = '(min-width: 816px) 704px, calc(100vw - 3.5rem)';

/** Homepage free-time cards: clamp(220px, 30vw, 480px); 62vw on small screens. */
export const FREETIME_SIZES =
  '(min-width: 1600px) 480px, (min-width: 768px) 30vw, (min-width: 485px) 300px, 62vw';
