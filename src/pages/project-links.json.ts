import type { APIRoute } from 'astro';
import { profile, projects } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /project-links.json — every outbound link (repo, demo, paper, other)
 * attached to a published, non-sample, non-confidential project, with
 * the project it belongs to and that project's page path, so link
 * checkers and aggregators do not have to scrape project pages.
 * Confidential projects are excluded entirely, matching the site's
 * rule that their links are suppressed. Distinct from /links.json,
 * which is the owner's contact/profile directory. Generated at build
 * time from the same validated content accessors the pages use.
 * Single new file; no shared files touched.
 */
export const GET: APIRoute = () => {
  const entries = projects
    .filter((p) => !p.sample && !p.confidential)
    .flatMap((p) =>
      p.links.map((link) => ({
        projectId: p.id,
        projectTitle: p.title,
        projectPath: withBase(`/projects/${p.id}`),
        label: link.label,
        url: link.url,
        kind: link.kind,
      })),
    );
  const byKind: Record<string, number> = {};
  for (const e of entries) byKind[e.kind] = (byKind[e.kind] ?? 0) + 1;
  const body = { name: profile.name, count: entries.length, byKind, links: entries };
  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
