/**
 * One Markdown pipeline for the whole system: the build (case studies,
 * bios) and the admin's live preview both call renderMarkdown, so what the
 * author previews is what the site ships.
 *
 * Raw HTML inside Markdown is escaped, not passed through — the rendered
 * output can contain only elements Markdown itself produces, so authored
 * content can never inject script.
 */
import { Marked, type Tokens } from 'marked';
import { withBase } from './paths';
import { PROSE_SIZES, responsiveSrcSet } from './responsive';

type InlineRendererThis = {
  parser: {
    parseInline(tokens: Tokens.Link['tokens']): string;
  };
};

type LinkTarget = {
  href: string;
  external: boolean;
};

const schemePattern = /^([a-z][a-z\d+.-]*):/i;
const dataImagePattern = /^data:image\/(?:png|jpeg|gif|webp);/i;

/**
 * Browsers discard ASCII tabs and newlines while parsing URLs. Compact the
 * value for both validation and output so the browser cannot interpret it
 * differently from these checks; this also removes other ASCII controls and
 * whitespace. Authored URLs should percent-encode meaningful spaces.
 */
function normalizeHref(href: string): string {
  return href.replace(/[\u0000-\u0020\u007f\s]/g, '').trim();
}

/**
 * Content stores site paths base-relative ("/media/projects/x.webp",
 * "/resume") so the same Markdown works from / or /RepoName/; prefix
 * root-relative destinations with the deploy base like every MediaRef
 * render does. Query/hash suffixes ride along untouched so withBase's
 * page-route trailing slash lands before them (/resume#top ->
 * /Portfolio/resume/#top). Already-prefixed paths go through withBase
 * too: it strips and re-adds the base, so a hand-pasted
 * /Portfolio/resume (or /Portfolio#work) still gains the canonical
 * trailing slash instead of bouncing through the host redirect — an
 * early return here used to bypass that canonicalization.
 */
function baseRelative(href: string): string {
  if (href.startsWith('//')) return href;
  if (!href.startsWith('/')) {
    // A hand-pasted base-prefixed reference without its leading slash
    // ("portfolio/resume", "portfolio/media/x.webp") is the same
    // already-prefixed site path paths.ts stripBase explicitly
    // recognises — but returning it untouched here left it relative,
    // so from /Portfolio/projects/<slug>/ the browser resolved it to
    // /Portfolio/projects/<slug>/portfolio/resume (404, and a broken
    // image with no srcset). Route only that form through withBase;
    // ordinary relative destinations (./, ../, sibling names) keep
    // resolving against the current page as authored.
    const base = import.meta.env.BASE_URL.replace(/^\/+|\/+$/g, '');
    const lower = href.toLowerCase();
    const baseLower = base.toLowerCase();
    const unslashedBase =
      base !== '' &&
      (lower === baseLower ||
        lower.startsWith(`${baseLower}/`) ||
        lower.startsWith(`${baseLower}?`) ||
        lower.startsWith(`${baseLower}#`));
    if (!unslashedBase) return href;
  }
  // withBase is suffix-aware, so the whole href goes through as-is.
  return withBase(href);
}

function safeLinkHref(value: string): LinkTarget | null {
  let href = normalizeHref(value);
  // An empty destination ([text]() or whitespace-only) would render
  // <a href="">, which reloads the current page on click; a bare scheme
  // (mailto:, https://) is equally dead. Both lose the anchor like any
  // other unsafe destination, keeping the link text.
  if (!href || /^[a-z][a-z\d+.-]*:(\/\/)?$/i.test(href)) return null;
  if (href.startsWith('//')) href = `https:${href}`;

  const scheme = schemePattern.exec(href)?.[1]?.toLowerCase();
  if (scheme === 'http' || scheme === 'https') {
    return { href, external: true };
  }
  if (scheme === 'mailto' || scheme === 'tel') {
    return { href, external: false };
  }
  if (scheme) return null;

  // Anchors, root-relative paths (base-prefixed), ./, ../, and
  // scheme-free relative paths.
  return { href: baseRelative(href), external: false };
}

function safeImageHref(value: string): string | null {
  let href = normalizeHref(value);
  // Same empty-destination guard as links: <img src=""> resolves to the
  // page URL, firing a wasted request and showing a broken-image icon;
  // the alt text renders instead.
  if (!href || /^[a-z][a-z\d+.-]*:(\/\/)?$/i.test(href)) return null;
  if (href.startsWith('//')) href = `https:${href}`;

  const scheme = schemePattern.exec(href)?.[1]?.toLowerCase();
  if (scheme === 'https') return href;
  if (scheme === 'data' && dataImagePattern.test(href)) return href;
  if (scheme) return null;

  // Scheme-free values are root-relative (base-prefixed) or ordinary
  // relative paths.
  return baseRelative(href);
}

type InlineToken = {
  type: string;
  text?: string;
  tokens?: InlineToken[];
};

/**
 * Alt text is read verbatim by screen readers, but marked hands the image
 * renderer the raw Markdown source as `text` — "Figure 1: *Servo* curve"
 * kept its asterisks (and backticks, link syntax, raw tags) in the alt
 * attribute. Walk the inline tokens instead and keep only their plain
 * text: emphasis/code/link wrappers contribute their inner text, raw
 * HTML tags contribute nothing, and entities authored in the source
 * ("&amp;") are decoded so escapeHtml re-encodes them exactly once.
 */
function plainAltText(tokens: InlineToken[] | undefined, fallback: string): string {
  if (!tokens?.length) return fallback;
  // Typographic named entities authors paste from rich text (&mdash;,
  // &rsquo;, &hellip;) must decode here too: left as-is, escapeHtml
  // re-encodes their ampersand and screen readers announce the literal
  // "&mdash;" instead of the dash. &amp; decodes last so an authored
  // "&amp;mdash;" (literal text) is not collapsed into a dash.
  const named: Record<string, string> = {
    quot: '"',
    apos: "'",
    lt: '<',
    gt: '>',
    nbsp: ' ',
    ndash: '–',
    mdash: '—',
    lsquo: '‘',
    rsquo: '’',
    ldquo: '“',
    rdquo: '”',
    hellip: '…',
  };
  const fromCodePoint = (entity: string, code: number): string =>
    // An out-of-range or surrogate numeric entity (&#999999999;) makes
    // String.fromCodePoint throw and would crash the whole build over
    // one alt text; keep the authored entity literal instead.
    code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
      ? String.fromCodePoint(code)
      : entity;
  const decodeEntities = (s: string): string =>
    s
      .replace(/&#x([0-9a-f]+);/gi, (entity, hex: string) =>
        fromCodePoint(entity, Number.parseInt(hex, 16)),
      )
      .replace(/&#(\d+);/g, (entity, dec: string) =>
        fromCodePoint(entity, Number.parseInt(dec, 10)),
      )
      .replace(
        /&(quot|apos|lt|gt|nbsp|ndash|mdash|lsquo|rsquo|ldquo|rdquo|hellip);/g,
        (entity, name: string) => named[name] ?? entity,
      )
      .replace(/&amp;/g, '&');
  const walk = (list: InlineToken[]): string =>
    list
      .map((token) => {
        if (token.type === 'html') return '';
        if (token.type === 'br') return ' ';
        if (token.tokens?.length) return walk(token.tokens);
        return decodeEntities(token.text ?? '');
      })
      .join('');
  return walk(tokens);
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const marked = new Marked({ gfm: true, breaks: false });

marked.use({
  renderer: {
    html({ text }: { text: string }) {
      return escapeHtml(text);
    },
    link(
      this: InlineRendererThis,
      { href, title, tokens }: Tokens.Link,
    ) {
      const text = this.parser.parseInline(tokens);
      const target = safeLinkHref(href);

      // Unsafe destinations lose the anchor but retain their safe inline text.
      if (!target) return text;

      const titleAttribute =
        title == null ? '' : ` title="${escapeHtml(title)}"`;
      const externalAttributes = target.external
        ? ' target="_blank" rel="noopener noreferrer"'
        : '';
      // Every hand-written external link on the site announces the new
      // tab ("GitHub (opens in a new tab)"); authored Markdown links
      // opened one silently for screen-reader users. The sr-only span
      // joins the accessible name without changing the visible text —
      // an aria-label would replace the authored text instead. Tailwind
      // scans src/**/*.ts, so the utility ships wherever global.css
      // loads (BaseLayout pages and the admin preview alike).
      const newTabNote = target.external
        ? '<span class="sr-only"> (opens in a new tab)</span>'
        : '';
      return `<a href="${escapeHtml(target.href)}"${titleAttribute}${externalAttributes}>${text}${newTabNote}</a>`;
    },
    image({ href, title, text, tokens }: Tokens.Image) {
      const alt = plainAltText(tokens as InlineToken[] | undefined, text);
      const src = safeImageHref(href);
      if (src === null) return escapeHtml(alt);

      const titleAttribute =
        title == null ? '' : ` title="${escapeHtml(title)}"`;
      // Content-media images get the same responsive variants every
      // other surface renders; external/data: images have no variants
      // and render exactly as before.
      const srcSet = responsiveSrcSet(src);
      const responsiveAttributes = srcSet
        ? ` srcset="${escapeHtml(srcSet)}" sizes="${PROSE_SIZES}"`
        : '';
      return `<img src="${escapeHtml(src)}"${responsiveAttributes} alt="${escapeHtml(alt)}"${titleAttribute} loading="lazy" decoding="async">`;
    },
  },
});

export function renderMarkdown(md: string): string {
  if (!md) return '';
  // Tables and code blocks are the two horizontally scrollable regions
  // Markdown produces (overflow-x: auto in project-detail.css and
  // global.css .prose). Chrome/Safari do not make scrollable regions
  // keyboard-focusable on their own, so a wide spec table or long code
  // line was unreachable by keyboard alone — tabindex puts the region
  // itself in the tab order, where arrow keys scroll it and the global
  // :focus-visible ring shows where you are. Raw HTML is escaped above
  // and code samples are entity-escaped by marked, so a literal
  // "<table>"/"<pre>" in the output can only be a generated element,
  // never authored text.
  return marked
    .parse(md, { async: false })
    .replace(/<table>/g, '<table tabindex="0">')
    .replace(/<pre>/g, '<pre tabindex="0">');
}
