/**
 * Per-project Open Graph cards, generated at build time.
 *
 * Every published project gets a real 1200×630 PNG at
 * /og/projects/<id>.png — the size and format link scrapers
 * (LinkedIn, X, Facebook, WhatsApp) actually render. Before this,
 * project pages pointed og:image at the raw cover file: a WebP at
 * whatever aspect ratio it was uploaded, which several scrapers
 * drop entirely.
 *
 * The card is composed from the project's own content (title,
 * tagline, category, cover) over the night palette from DESIGN.md,
 * so a new project added through the admin panel gets a correct
 * card on the next build with no manual step. Nothing here invents
 * content: if a field is empty, its line is simply omitted.
 */
import { readFileSync, statSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import sharp from 'sharp';
import type { Profile, Project } from './types';
import { PROJECT_STATUS_LABEL, stripBase } from './paths';

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

/* Night palette (DESIGN.md): page, panel, text, muted, accent. */
const PAGE = '#0B1E28';
const TEXT = '#EAF2F5';
const MUTED = '#9DB4BF';
const ACCENT = '#F0A63C';

function escapeXml(s: string): string {
  return s
    // XML 1.0 forbids C0 controls (except tab/newline/CR) even
    // entity-encoded; one pasted into a title/tagline/name/headline
    // (PDF/terminal paste) makes sharp's SVG parser throw and fails
    // the whole build. Strip them — never valid visible text.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/** Greedy word wrap by character budget; hard-caps the line count.
 * Counts/slices by Unicode code point ([...str]), not UTF-16 code unit:
 * an emoji in a title/tagline is a surrogate pair, and a .slice() landing
 * between its halves leaves a lone surrogate that UTF-8 encoding turns
 * into U+FFFD (�) on the rendered card. */
function wrap(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if ([...next].length <= maxChars || !line) {
      line = next;
    } else {
      lines.push(line);
      line = word;
      if (lines.length === maxLines) break;
    }
  }
  if (lines.length < maxLines && line) lines.push(line);
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    lines[maxLines - 1] = `${(lines[maxLines - 1] ?? '').replace(/[\s.,;:—-]+$/, '')}…`;
  }
  // A single word longer than the budget lands on its own line uncapped
  // (the greedy loop must place it somewhere) and would run off the
  // card edge; hard-cap every line to the budget with an ellipsis.
  return lines.map((l) => {
    const chars = [...l];
    return chars.length > maxChars
      ? `${chars.slice(0, maxChars - 1).join('').replace(/[\s.,;:—-]+$/, '')}…`
      : l;
  });
}

function textLines(
  lines: string[],
  x: number,
  y: number,
  size: number,
  lineHeight: number,
  attrs: string,
): string {
  return lines
    .map(
      (line, i) =>
        `<text x="${x}" y="${y + i * lineHeight}" font-size="${size}" ${attrs}>${escapeXml(line)}</text>`,
    )
    .join('');
}

/** The SVG overlay: gradient veil + type. Transparent where the cover shows. */
function overlaySvg(project: Project, profile: Profile, hasCover: boolean): string {
  const titleLines = wrap(project.title, 26, 3);
  const taglineLines = project.tagline ? wrap(project.tagline, 52, 2) : [];
  const eyebrow = wrap(
    [project.category, PROJECT_STATUS_LABEL[project.status]]
      .filter(Boolean)
      .join('  ·  ')
      .toUpperCase(),
    54,
    1,
  )[0] ?? '';
  // A 3-line title at the usual baseline pushes the 2-line tagline's
  // second line to y=540, on top of the name line (baseline 566);
  // start a 3-line title higher so the whole block keeps its spacing.
  const titleY = titleLines.length >= 3 ? 214 : 250;
  const taglineY = titleY + titleLines.length * 74 + 26;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_WIDTH}" height="${OG_HEIGHT}" viewBox="0 0 ${OG_WIDTH} ${OG_HEIGHT}">
  <defs>
    <linearGradient id="veil" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="${PAGE}" stop-opacity="0.97"/>
      <stop offset="0.62" stop-color="${PAGE}" stop-opacity="0.88"/>
      <stop offset="1" stop-color="${PAGE}" stop-opacity="${hasCover ? '0.35' : '1'}"/>
    </linearGradient>
    <linearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0.55" stop-color="${PAGE}" stop-opacity="0"/>
      <stop offset="1" stop-color="${PAGE}" stop-opacity="0.92"/>
    </linearGradient>
  </defs>
  ${hasCover ? '' : `<rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="${PAGE}"/>`}
  <rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="url(#veil)"/>
  <rect width="${OG_WIDTH}" height="${OG_HEIGHT}" fill="url(#floor)"/>
  <rect x="72" y="72" width="56" height="6" fill="${ACCENT}"/>
  <text x="72" y="128" font-family="'DejaVu Sans Mono', monospace" font-size="24" letter-spacing="4" fill="${ACCENT}">${escapeXml(eyebrow)}</text>
  ${textLines(titleLines, 72, titleY, 64, 74, `font-family="'Archivo', 'DejaVu Sans', sans-serif" font-weight="700" fill="${TEXT}"`)}
  ${textLines(taglineLines, 72, taglineY, 30, 42, `font-family="'Archivo', 'DejaVu Sans', sans-serif" fill="${MUTED}"`)}
  <text x="72" y="${OG_HEIGHT - 64}" font-family="'DejaVu Sans Mono', monospace" font-size="26" letter-spacing="2" fill="${TEXT}">${escapeXml(wrap(profile.name.toUpperCase(), 56, 1)[0] ?? '')}</text>
  ${
    profile.headline
      ? `<text x="72" y="${OG_HEIGHT - 28}" font-family="'DejaVu Sans Mono', monospace" font-size="20" letter-spacing="1" fill="${MUTED}">${escapeXml(wrap(profile.headline, 64, 1)[0] ?? '')}</text>`
      : ''
  }
</svg>`;
}

/** Resolve a base-relative MediaRef to a file under public/, or null. */
function coverPath(project: Project): string | null {
  if (!project.cover) return null;
  // Stored base-relative, but a base-prefixed cover renders fine on the
  // page through withBase — strip the base or the public/ lookup misses
  // and the card silently loses its cover backdrop.
  // Same for a ?query/#hash suffix (cache-busting): paths.ts preserves
  // it for rendering, but the public/ file lookup must not include it
  // or the file lookup misses and the card silently loses its backdrop.
  const stripped = stripBase(project.cover);
  const cut = stripped.search(/[?#]/);
  const rawRel = (cut === -1 ? stripped : stripped.slice(0, cut)).replace(/^\/+/, '');
  // A percent-encoded cover (my%20rover.webp, copied from a URL bar)
  // renders fine — the server decodes it — but the file on disk has the
  // decoded name, so decode before the lookup or the backdrop is lost.
  // Decode after the ?/# cut so %23 stays a filename character, and
  // before resolving so an encoded %2e%2e still hits the boundary guard.
  let decoded = rawRel;
  try {
    decoded = decodeURIComponent(rawRel);
  } catch {
    /* Malformed percent-encoding: fall back to the raw path string. */
  }
  // Resolve against public/ and require the result strictly inside it:
  // a cover of "/" (or "/Portfolio/") resolves to public/ itself, which
  // existsSync happily reports as present, and a directory cover then
  // throws EISDIR on read. Backslashes are separators on some systems,
  // so normalize them before resolving or "..\\..\\x" slips the guard.
  const publicDir = resolve(process.cwd(), 'public');
  const abs = resolve(publicDir, decoded.replace(/\\/g, '/'));
  if (!abs.startsWith(`${publicDir}${sep}`)) return null;
  try {
    return statSync(abs).isFile() ? abs : null;
  } catch {
    return null;
  }
}

/** Render one project's 1200×630 OG card as a PNG buffer. */
export async function renderProjectOgCard(
  project: Project,
  profile: Profile,
): Promise<Buffer> {
  const cover = coverPath(project);
  const overlay = Buffer.from(overlaySvg(project, profile, cover !== null));

  if (!cover) {
    return sharp(overlay).png().toBuffer();
  }

  try {
    const backdrop = await sharp(readFileSync(cover))
      .resize(OG_WIDTH, OG_HEIGHT, { fit: 'cover', position: 'centre' })
      .modulate({ brightness: 0.72, saturation: 0.9 })
      .png()
      .toBuffer();
    return await sharp(backdrop)
      .composite([{ input: overlay }])
      .png()
      .toBuffer();
  } catch {
    /* An unreadable cover must never break the build: typographic card. */
    return sharp(Buffer.from(overlaySvg(project, profile, false)))
      .png()
      .toBuffer();
  }
}
