import type { APIRoute } from 'astro';
import { profile, projects } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /stack.json — machine-readable technology index: every stack entry
 * named by a published, non-sample project, with the projects that
 * use it. Generated at build time from the same validated content
 * accessors the pages use, so it can never drift from what the site
 * shows. Sorted by project count, then name. Base-aware absolute
 * project URLs. Single new file; no shared files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  interface ProjectRef {
    id: string;
    title: string;
    category: string;
    status: string;
    url: string;
  }

  const byTech = new Map<string, ProjectRef[]>();
  for (const p of projects.filter((p) => !p.sample)) {
    const ref: ProjectRef = {
      id: p.id,
      title: p.title,
      category: p.category,
      status: p.status,
      url: url(`/projects/${p.id}`),
    };
    for (const tech of new Set(p.stack.map((s) => s.trim()).filter(Boolean))) {
      const list = byTech.get(tech) ?? [];
      list.push(ref);
      byTech.set(tech, list);
    }
  }

  const stack = [...byTech.entries()]
    .map(([name, usedIn]) => ({ name, projectCount: usedIn.length, projects: usedIn }))
    .sort((a, b) => b.projectCount - a.projectCount || a.name.localeCompare(b.name));

  const body = { name: profile.name, count: stack.length, stack };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
