import type { APIRoute } from 'astro';
import { education, experience, profile, projects } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /durations.json — computed tenure as data: how long each published,
 * non-sample project, experience item, and education item ran (or has
 * been running, when ongoing), in whole months and days, so tools can
 * rank depth of experience without redoing date maths. Durations are
 * computed at build time from the same validated content accessors the
 * pages use; ongoing items are measured to the build date and flagged.
 * Single new file; no shared files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;
  const today = new Date();
  const buildDate = today.toISOString().slice(0, 10);

  const measure = (startDate: string, endDate?: string) => {
    const start = new Date(`${startDate}T00:00:00Z`);
    const end = endDate ? new Date(`${endDate}T00:00:00Z`) : today;
    const days = Math.max(0, Math.round((end.getTime() - start.getTime()) / 86_400_000));
    let months =
      (end.getUTCFullYear() - start.getUTCFullYear()) * 12 +
      (end.getUTCMonth() - start.getUTCMonth());
    if (end.getUTCDate() < start.getUTCDate()) months -= 1;
    return { ongoing: !endDate, days, months: Math.max(0, months) };
  };

  type Entry = {
    kind: 'project' | 'experience' | 'education';
    id: string;
    title: string;
    startDate: string;
    endDate?: string;
    ongoing: boolean;
    days: number;
    months: number;
    url?: string;
  };
  const entries: Entry[] = [
    ...projects
      .filter((p) => !p.sample)
      .map((p) => ({
        kind: 'project' as const,
        id: p.id,
        title: p.title,
        startDate: p.startDate,
        ...(p.endDate ? { endDate: p.endDate } : {}),
        ...measure(p.startDate, p.endDate),
        url: url(`/projects/${p.id}`),
      })),
    ...experience
      .filter((e) => !e.sample)
      .map((e) => ({
        kind: 'experience' as const,
        id: e.id,
        title: `${e.role} — ${e.organisation}`,
        startDate: e.startDate,
        ...(e.endDate ? { endDate: e.endDate } : {}),
        ...measure(e.startDate, e.endDate),
      })),
    ...education
      .filter((e) => !e.sample)
      .map((e) => ({
        kind: 'education' as const,
        id: e.id,
        title: `${e.qualification} — ${e.institution}`,
        startDate: e.startDate,
        ...(e.endDate ? { endDate: e.endDate } : {}),
        ...measure(e.startDate, e.endDate),
      })),
  ].sort((a, b) => b.days - a.days);

  const body = { name: profile.name, buildDate, count: entries.length, entries };
  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
