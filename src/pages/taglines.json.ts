import type { APIRoute } from 'astro';
import { profile, projects } from '../lib/content';

/**
 * /taglines.json — the one-line tagline for every published, non-sample,
 * non-confidential project, in site order, so card and social-preview
 * generators do not have to scrape project pages. Generated at build time
 * from the same validated content accessors the pages use.
 * Single new file; no shared files touched.
 */
export const GET: APIRoute = () => {
  const taglines = projects
    .filter((p) => !p.sample && !p.confidential)
    .map((p) => ({ projectId: p.id, projectTitle: p.title, tagline: p.tagline }));
  const body = { name: profile.name, count: taglines.length, taglines };
  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
