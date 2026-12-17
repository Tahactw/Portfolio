import type { APIRoute } from 'astro';
import { profile, projects } from '../lib/content';

/**
 * /slugs.json — the canonical slug of every published, non-sample
 * project with its title and page path, in the site's own display
 * order, so link checkers, sitemap tooling, and the admin panel can
 * resolve project URLs without scraping the work list. Generated at
 * build time from the same validated content accessors the pages
 * use. Single new file; no shared files touched.
 */
export const GET: APIRoute = () => {
  const slugs = projects
    .filter((p) => !p.sample)
    .map((p) => ({
      slug: p.id,
      title: p.title,
      path: `/projects/${p.id}/`,
      featured: p.featured,
      status: p.status,
    }));

  const body = { name: profile.name, count: slugs.length, slugs };
  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
