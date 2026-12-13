import type { APIRoute } from 'astro';
import { certificates, education, experience, profile, projects } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /archive.json — the whole public record grouped by year, newest
 * first: published, non-sample projects, certificates, experience,
 * and education, each entry carrying its date, title, and the page
 * it lives on. Generated at build time from the same validated
 * content accessors the pages use, so it can never drift from what
 * the site itself shows. Companion to /timeline.json (one flat
 * chronological list); this is the year-bucketed view for archive
 * pages, aggregators, and crawlers. Single new file; no shared
 * files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  interface Entry {
    type: 'project' | 'certificate' | 'experience' | 'education';
    id: string;
    title: string;
    date: string;
    url: string;
  }

  const entries: Entry[] = [
    ...projects
      .filter((p) => !p.sample)
      .map((p): Entry => ({
        type: 'project',
        id: p.id,
        title: p.title,
        date: p.startDate,
        url: url(`/projects/${p.id}`),
      })),
    ...certificates
      .filter((c) => !c.sample)
      .map((c): Entry => ({
        type: 'certificate',
        id: c.id,
        title: c.title,
        date: c.issueDate,
        url: url('/certificates'),
      })),
    ...experience
      .filter((e) => !e.sample)
      .map((e): Entry => ({
        type: 'experience',
        id: e.id,
        title: `${e.role} — ${e.organisation}`,
        date: e.startDate,
        url: url('/resume'),
      })),
    ...education
      .filter((e) => !e.sample)
      .map((e): Entry => ({
        type: 'education',
        id: e.id,
        title: `${e.qualification} — ${e.institution}`,
        date: e.startDate,
        url: url('/resume'),
      })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  const byYear = new Map<string, Entry[]>();
  for (const entry of entries) {
    const year = entry.date.slice(0, 4);
    const bucket = byYear.get(year);
    if (bucket) bucket.push(entry);
    else byYear.set(year, [entry]);
  }

  const body = {
    name: profile.name,
    years: [...byYear.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([year, items]) => ({ year: Number(year), count: items.length, items })),
  };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
