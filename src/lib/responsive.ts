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
  // A hand-committed filename may carry literal spaces/commas (uploads
  // are slugified, hand commits are not): in srcset a space starts the
  // width descriptor and a comma starts the next candidate, so the raw
  // URL parses into broken candidates. Percent-encode those two — an
  // already-encoded %20 reference has no literal space/comma and passes
  // through, and the generated variant file ("my cover-360w.webp") is
  // served at the encoded URL. The suffix needs the same treatment: a
  // comma is legal in a query (?v=1,2) yet still splits srcset
  // candidates, and a literal space starts the descriptor early.
  // Encoding only space/comma leaves ? # = & delimiters untouched.
  const encodeSrcSetPath = (url: string) => url.replace(/ /g, '%20').replace(/,/g, '%2C');
  return VARIANT_WIDTHS.map(
    (w) => `${encodeSrcSetPath(withBase(variantPath(rel, w)))}${encodeSrcSetPath(suffix)} ${w}w`,
  ).join(', ');
}

/*
 * Slot widths derived from the layout: .wrap is max 72rem with
 * clamp(1.25rem, 4vw, 2.5rem) inline padding, so content tops out at
 * 1072px once the viewport reaches 1232px.
 */

/**
 * Certificate cards (.ref-cert-grid): 1 col to 820px, 2 cols above,
 * 24px gap, 24px card padding, inside .ref-page__main (max 1360px,
 * inline padding clamp(20px, 4vw, 48px)). The old value assumed a
 * 3-column .wrap grid, so desktop browsers fetched a ~341w variant
 * for a 572px slot and certificate images rendered blurry.
 */
export const CERT_SIZES =
  '(min-width: 1360px) 572px, (min-width: 1200px) calc((100vw - 216px) / 2), ' +
  '(min-width: 821px) calc(46vw - 60px), (min-width: 501px) calc(92vw - 48px), ' +
  'calc(100vw - 88px)';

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
