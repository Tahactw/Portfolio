import type { APIRoute } from 'astro';
import { experience, profile, projects } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /highlights.json — the recruiter-skim layer as data: every highlight
 * line from published, non-sample projects and experience items, with
 * its source, so a tool can surface outcomes without scraping pages.
 * Generated at build time from the same validated content accessors
 * the pages use. Base-aware absolute project URLs. Single new file;
 * no shared files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  type Entry = {
    kind: 'project' | 'experience';
    id: string;
    title: string;
    startDate: string;
    endDate?: string;
    url?: string;
    highlights: string[];
  };
  const entries: Entry[] = [
    ...projects
      .filter((p) => !p.sample && p.highlights.length > 0)
      .map((p) => ({
        kind: 'project' as const,
        id: p.id,
        title: p.title,
        startDate: p.startDate,
        ...(p.endDate ? { endDate: p.endDate } : {}),
        url: url(`/projects/${p.id}`),
        highlights: p.highlights,
      })),
    ...experience
      .filter((e) => !e.sample && e.highlights.length > 0)
      .map((e) => ({
        kind: 'experience' as const,
        id: e.id,
        title: `${e.role} — ${e.organisation}`,
        startDate: e.startDate,
        ...(e.endDate ? { endDate: e.endDate } : {}),
        highlights: e.highlights,
      })),
  ].sort((a, b) => b.startDate.localeCompare(a.startDate));

  const body = {
    name: profile.name,
    count: entries.reduce((n, e) => n + e.highlights.length, 0),
    entries,
  };
  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
