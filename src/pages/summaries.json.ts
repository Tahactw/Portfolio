import type { APIRoute } from 'astro';
import { profile, projects } from '../lib/content';

/**
 * /summaries.json — the tagline and summary for every published,
 * non-sample, non-confidential project, in site order, so link
 * previews, directories, and other agents can quote the same
 * card-level copy the site shows without scraping project pages.
 * Generated at build time from the same validated content accessors
 * the pages use. Single new file; no shared files touched.
 */
export const GET: APIRoute = () => {
  const summaries = projects
    .filter((p) => !p.sample && !p.confidential)
    .map((p) => ({
      projectId: p.id,
      projectTitle: p.title,
      tagline: p.tagline,
      summary: p.summary,
    }));
  const body = { name: profile.name, count: summaries.length, summaries };
  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
