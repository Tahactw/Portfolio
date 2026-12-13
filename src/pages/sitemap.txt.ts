import type { APIRoute } from 'astro';
import { projects } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /sitemap.txt — a plain-text sitemap (one absolute URL per line, the
 * format every crawler accepts), generated at build time from the same
 * validated content accessors the pages use, so it can never list an
 * unpublished project or drift from what the site says. Companion to
 * the generated sitemap-index.xml for tools that prefer the text form.
 * Admin and 404 are deliberately absent, matching the XML sitemap
 * filter in astro.config.mjs.
 *
 * Single new file; no shared files touched. A `Sitemap:` line for this
 * file in robots.txt.ts is a deliberate follow-up once the endpoint
 * queue merges, so this slice cannot collide with it.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  const pages = ['/', '/about', '/certificates', '/contact', '/projects', '/resume'];
  const body = [
    ...pages.map(url),
    ...projects.map((p) => url(`/projects/${p.id}`)),
    '',
  ].join('\n');

  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
