import type { APIRoute } from 'astro';
import {
  certificates,
  education,
  experience,
  profile,
  projects,
  skillGroups,
  testimonials,
} from '../lib/content';

/**
 * /counts.json — headline totals across the published, non-sample content:
 * collection sizes, project counts by category and status, and featured
 * totals. Confidential projects count toward totals but are never named.
 * Generated at build time from the same validated content accessors the
 * pages use. Single new file; no shared files touched.
 */
export const GET: APIRoute = () => {
  const realProjects = projects.filter((p) => !p.sample);
  const byCategory: Record<string, number> = {};
  const byStatus: Record<string, number> = {};
  for (const p of realProjects) {
    byCategory[p.category] = (byCategory[p.category] ?? 0) + 1;
    byStatus[p.status] = (byStatus[p.status] ?? 0) + 1;
  }
  const body = {
    name: profile.name,
    totals: {
      projects: realProjects.length,
      certificates: certificates.filter((c) => !c.sample).length,
      experience: experience.filter((e) => !e.sample).length,
      education: education.filter((e) => !e.sample).length,
      skillGroups: skillGroups.length,
      skills: skillGroups.reduce((n, g) => n + g.skills.length, 0),
      testimonials: testimonials.filter((t) => !t.sample).length,
    },
    featured: {
      projects: realProjects.filter((p) => p.featured).length,
      certificates: certificates.filter((c) => !c.sample && c.featured).length,
    },
    projectsByCategory: byCategory,
    projectsByStatus: byStatus,
  };
  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
