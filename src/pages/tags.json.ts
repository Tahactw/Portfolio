import type { APIRoute } from 'astro';
import { certificates, profile, projects } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /tags.json — a machine-readable index of the facets the site filters
 * by: project tags, project categories, and certificate skills, each
 * with a count and the ids carrying it. Generated at build time from
 * the same validated content accessors the pages use, so it can never
 * list a facet from unpublished work or drift from what the site says.
 * Honesty rule (same as /projects.json): sample-flagged seed entries
 * are excluded until the sample purge, so categories are recomputed
 * from the surviving projects rather than taken from the profile.
 * Companion to /projects.json, /certificates.json and /search.json.
 * Single new file; no shared files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  const liveProjects = projects.filter((p) => p.sample !== true);
  const liveCertificates = certificates.filter((c) => c.sample !== true);

  const facets = (entries: { id: string; values: string[] }[]) => {
    const byValue = new Map<string, string[]>();
    for (const entry of entries) {
      for (const value of new Set(entry.values)) {
        const ids = byValue.get(value) ?? [];
        ids.push(entry.id);
        byValue.set(value, ids);
      }
    }
    return [...byValue.entries()]
      .map(([name, ids]) => ({ name, count: ids.length, ids }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  };

  const body = {
    name: profile.name,
    headline: profile.headline,
    url: url('/projects'),
    projectTags: facets(liveProjects.map((p) => ({ id: p.id, values: p.tags }))),
    projectCategories: facets(
      liveProjects.map((p) => ({ id: p.id, values: [p.category] })),
    ),
    certificateSkills: facets(
      liveCertificates.map((c) => ({ id: c.id, values: c.skills })),
    ),
  };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
