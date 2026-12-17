import type { APIRoute } from 'astro';
import { profile, projects } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /categories.json — the site's project category vocabulary as
 * machine-readable data: every category declared in the validated
 * profile, in profile order, with the count and base-aware URLs of the
 * published, non-sample projects filed under it. Generated at build
 * time from the same content accessors the projects page filter uses,
 * so the facet list can never drift from what the site itself shows.
 * Categories with no published projects yet are kept (count 0) so
 * consumers see the full vocabulary, not just the active subset.
 * Companion to /projects.json (the projects themselves) and
 * /tags.json (the free-form tag layer); this is the curated taxonomy.
 * Single new file; no shared files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  const published = projects.filter((p) => !p.sample);

  const categories = profile.categories.map((name) => {
    const inCategory = published.filter((p) => p.category === name);
    return {
      name,
      active: inCategory.length > 0,
      projectCount: inCategory.length,
      projects: inCategory.map((p) => ({
        id: p.id,
        title: p.title,
        url: url(`/projects/${p.id}`),
      })),
    };
  });

  const body = {
    owner: profile.name,
    projectsUrl: url('/projects'),
    totalCategories: categories.length,
    activeCategories: categories.filter((c) => c.active).length,
    categories,
  };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
