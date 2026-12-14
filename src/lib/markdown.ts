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

function safeLinkHref(value: string): LinkTarget | null {
  let href = normalizeHref(value);
  if (href.startsWith('//')) href = `https:${href}`;

  const scheme = schemePattern.exec(href)?.[1]?.toLowerCase();
  if (scheme === 'http' || scheme === 'https') {
    return { href, external: true };
  }
  if (scheme === 'mailto' || scheme === 'tel') {
    return { href, external: false };
  }
  if (scheme) return null;

  // Anchors, root-relative paths, ./, ../, and scheme-free relative paths.
  return { href, external: false };
}

function safeImageHref(value: string): string | null {
  let href = normalizeHref(value);
  if (href.startsWith('//')) href = `https:${href}`;

  const scheme = schemePattern.exec(href)?.[1]?.toLowerCase();
  if (scheme === 'https') return href;
  if (scheme === 'data' && dataImagePattern.test(href)) return href;
  if (scheme) return null;

  // Scheme-free values are root-relative or ordinary relative paths.
  return href;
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
      return `<a href="${escapeHtml(target.href)}"${titleAttribute}${externalAttributes}>${text}</a>`;
    },
    image({ href, title, text }: Tokens.Image) {
      const src = safeImageHref(href);
      if (src === null) return escapeHtml(text);

      const titleAttribute =
        title == null ? '' : ` title="${escapeHtml(title)}"`;
      return `<img src="${escapeHtml(src)}" alt="${escapeHtml(text)}"${titleAttribute} loading="lazy" decoding="async">`;
    },
  },
});

export function renderMarkdown(md: string): string {
  if (!md) return '';
  return marked.parse(md, { async: false });
}
