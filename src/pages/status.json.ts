import type { APIRoute } from 'astro';
import { profile, projects } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /status.json — machine-readable project-status index: published,
 * non-sample projects grouped by their lifecycle status, in a fixed
 * status order. Generated at build time from the same validated
 * content accessors the pages use, so it can never drift from what
 * the site shows. Base-aware absolute URLs. Single new file; no
 * shared files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  const order = ['in-progress', 'completed', 'planned', 'archived'] as const;

  const statuses = order.map((status) => {
    const items = projects
      .filter((p) => !p.sample && p.status === status)
      .map((p) => ({
        id: p.id,
        title: p.title,
        category: p.category,
        featured: p.featured,
        startDate: p.startDate,
        ...(p.endDate ? { endDate: p.endDate } : {}),
        url: url(`/projects/${p.id}`),
      }));
    return { status, count: items.length, projects: items };
  });

  const body = {
    name: profile.name,
    count: statuses.reduce((n, s) => n + s.count, 0),
    statuses,
  };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
