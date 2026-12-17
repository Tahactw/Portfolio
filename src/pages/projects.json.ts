import type { APIRoute } from 'astro';
import { profile, projects } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /projects.json — a machine-readable index of the published work,
 * generated at build time from the same validated content accessors the
 * pages use, so it can never list an unpublished project or drift from
 * what the site says. Honesty rule (same as resume.astro): sample-flagged
 * seed entries are excluded until the sample purge. Confidential projects
 * keep their public summary but their links are suppressed, matching the
 * content model. Single new file; no shared files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  const body = {
    name: profile.name,
    headline: profile.headline,
    url: url('/'),
    projects: projects
      .filter((p) => p.sample !== true)
      .map((p) => ({
        id: p.id,
        title: p.title,
        tagline: p.tagline,
        summary: p.summary,
        role: p.role,
        status: p.status,
        category: p.category,
        tags: p.tags,
        stack: p.stack,
        startDate: p.startDate,
        ...(p.endDate ? { endDate: p.endDate } : {}),
        featured: p.featured,
        url: url(`/projects/${p.id}`),
        cover: url(p.cover),
        links: p.confidential ? [] : p.links,
        metrics: p.metrics,
        highlights: p.highlights,
      })),
  };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
