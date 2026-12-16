import type { Project } from './types';

/**
 * Canonical project-status vocabulary — the one wording every surface
 * uses: project cards, the case-study spec sheet, OG-card eyebrows and
 * the admin status picker. (Cards once said "Under construction" /
 * "Retired" while the detail page and admin said "In progress" /
 * "Archived", so the same project changed status wording on click.)
 */
export const PROJECT_STATUS_LABEL: Record<Project['status'], string> = {
  completed: 'Completed',
  'in-progress': 'In progress',
  planned: 'Planned',
  archived: 'Archived',
};

/**
 * Media references are stored base-relative in the content files
 * ("/media/projects/x.webp") so the same JSON works whether the site is
 * served from / or /RepoName/. Everything that renders a MediaRef goes
 * through withBase().
 */
/**
 * Inverse of withBase for consumers that need the stored base-relative
 * form: the responsive-srcset builder (variant names are derived from
 * "/media/...") and the OG-card cover resolver (files live under
 * public/). Content is stored base-relative, but a hand-edited
 * base-prefixed reference ("/Portfolio/media/x.webp") renders fine
 * through withBase — without this strip it silently lost its srcset
 * and its OG backdrop while the <img> itself worked.
 */
export function stripBase(p: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/+$/, '');
  if (
    base &&
    (p === base || p.startsWith(`${base}/`) || p.startsWith(`${base}?`) || p.startsWith(`${base}#`))
  )
    return p.slice(base.length) || '/';
  return p;
}

export function withBase(p: string): string {
  const base = import.meta.env.BASE_URL.replace(/\/+$/, '');
  if (!p) return p;
  // Absolute-scheme (https:, data:, blob:, mailto:), protocol-relative
  // (//host/...) and hash-only references are not site paths: prefixing
  // them mangles the URL (/Portfolio/https://...), so they pass through
  // untouched — responsive.ts already promises external/blob media
  // "render exactly as before", and the CSP allows https:/blob: images.
  if (/^[a-z][a-z\d+.-]*:/i.test(p) || p.startsWith('//') || p.startsWith('#')) return p;
  // Already base-prefixed paths must not double-prefix
  // (/Portfolio/media/x.webp -> /Portfolio/Portfolio/media/x.webp);
  // markdown.ts guarded this for authored links, every caller gets it
  // now. Strip the base and let the normal path below re-add it, so the
  // page-route trailing slash still lands (/Portfolio/resume -> .../resume/).
  p = stripBase(p);
  // Query/hash suffixes ride along untouched: the page-route trailing
  // slash must land before them (/resume#top -> /Portfolio/resume/#top),
  // never after, where it would corrupt the anchor/query value.
  const cut = p.search(/[?#]/);
  const rawPath = cut === -1 ? p : p.slice(0, cut);
  const suffix = cut === -1 ? '' : p.slice(cut);
  const path = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  // Page routes are directories on GitHub Pages: canonical URLs and the
  // sitemap already use the trailing-slash form, so link straight there
  // instead of bouncing through the host's 301 redirect. Files and
  // already-slashed paths pass through. A dot alone does not make a
  // file — a dotted route segment (/releases/v1.2) is still a page —
  // so only known static-asset extensions count as files.
  const last = path.split('/').pop() ?? '';
  const isFile =
    /\.(?:png|jpe?g|webp|svg|gif|avif|ico|pdf|xml|json|txt|css|m?js|woff2?|mp3|mp4|webm|mov|wav|ogg|glb|gltf|html?|md|zip|webmanifest)$/i.test(
      last,
    );
  const isPage = path !== '/' && !path.endsWith('/') && !isFile;
  return `${base}${path}${isPage ? '/' : ''}${suffix}`;
}

/** YYYY-MM-DD -> "Mar 2026". Bad input comes back unchanged. */
export function formatDate(iso: string | undefined): string {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Date span in the drawing-annotation voice: "Mar 2025 — present". */
export function dateSpan(start: string, end?: string): string {
  return `${formatDate(start)} — ${end ? formatDate(end) : 'present'}`;
}
