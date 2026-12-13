import type { APIRoute } from 'astro';
import { education, profile } from '../lib/content';

/**
 * /coursework.json — machine-readable coursework index: every course named
 * by published, non-sample education entries, grouped by course name.
 * Generated at build time from the same validated content accessors the
 * pages use, so it can never drift from what the site shows. Single new
 * file; no shared files touched.
 */
export const GET: APIRoute = () => {
  const byCourse = new Map<string, { educationId: string; qualification: string; institution: string }[]>();
  for (const e of education) {
    if (e.sample) continue;
    for (const c of e.coursework) {
      const course = c?.trim();
      if (!course) continue;
      const list = byCourse.get(course) ?? [];
      list.push({ educationId: e.id, qualification: e.qualification, institution: e.institution });
      byCourse.set(course, list);
    }
  }

  const coursework = [...byCourse.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([course, entries]) => ({ course, count: entries.length, entries }));

  const body = {
    name: profile.name,
    count: coursework.length,
    coursework,
  };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
