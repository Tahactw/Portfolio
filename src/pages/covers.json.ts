import type { APIRoute } from 'astro';
import { profile, projects } from '../lib/content';

/**
 * /covers.json — the cover image for every published, non-sample,
 * non-confidential project, in site order, so social-card generators
 * and link checkers do not have to scrape project pages. Generated at
 * build time from the same validated content accessors the pages use.
 * Single new file; no shared files touched.
 */
export const GET: APIRoute = () => {
  const covers = projects
    .filter((p) => !p.sample && !p.confidential)
    .map((p) => ({ projectId: p.id, projectTitle: p.title, cover: p.cover }));
  const body = { name: profile.name, count: covers.length, covers };
  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
