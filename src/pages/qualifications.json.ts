import type { APIRoute } from 'astro';
import { education, profile } from '../lib/content';

/**
 * /qualifications.json — qualification index for every published,
 * non-sample education entry (qualification, institution, dates and
 * coursework), so recruiters and tools can read the education record
 * without scraping the resume page. Generated at build time from the
 * same validated content accessors the pages use. Single new file;
 * no shared files touched.
 */
export const GET: APIRoute = () => {
  const entries = education
    .filter((e) => !e.sample)
    .map((e) => ({
      id: e.id,
      qualification: e.qualification,
      institution: e.institution,
      location: e.location ?? null,
      startDate: e.startDate,
      endDate: e.endDate ?? null,
      ongoing: !e.endDate,
      coursework: e.coursework,
      courseworkCount: e.coursework.length,
    }));
  const body = { name: profile.name, count: entries.length, qualifications: entries };
  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
