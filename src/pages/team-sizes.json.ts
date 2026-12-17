import type { APIRoute } from 'astro';
import { profile, projects } from '../lib/content';

/**
 * /team-sizes.json — team-size index for every published, non-sample,
 * non-confidential project (team size when recorded, role, status), so
 * recruiters can gauge collaboration scale without scraping project pages.
 * Generated at build time from the same validated content accessors the
 * pages use. Single new file; no shared files touched.
 */
export const GET: APIRoute = () => {
  const entries = projects
    .filter((p) => !p.sample && !p.confidential)
    .map((p) => ({
      projectId: p.id,
      title: p.title,
      teamSize: p.teamSize ?? null,
      role: p.role,
      status: p.status,
      startDate: p.startDate,
      endDate: p.endDate ?? null,
    }))
    .sort((a, b) => (b.teamSize ?? 0) - (a.teamSize ?? 0));
  const body = { name: profile.name, count: entries.length, projects: entries };
  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
