import type { APIRoute } from 'astro';
import { profile, projects } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /years.json — machine-readable year index: published, non-sample
 * projects grouped by start year, newest year first (matching the
 * chronological recent-work list). Generated at build time from the
 * same validated content accessors the pages use, so it can never
 * drift from what the site shows. Base-aware absolute URLs. Single
 * new file; no shared files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  const byYear = new Map<string, typeof projects>();
  for (const p of projects.filter((x) => !x.sample)) {
    const year = p.startDate.slice(0, 4);
    const list = byYear.get(year) ?? [];
    list.push(p);
    byYear.set(year, list);
  }

  const years = [...byYear.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([year, items]) => ({
      year,
      count: items.length,
      projects: items.map((p) => ({
        id: p.id,
        title: p.title,
        category: p.category,
        status: p.status,
        featured: p.featured,
        startDate: p.startDate,
        ...(p.endDate ? { endDate: p.endDate } : {}),
        url: url(`/projects/${p.id}`),
      })),
    }));

  const body = {
    name: profile.name,
    count: years.reduce((n, y) => n + y.count, 0),
    years,
  };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
