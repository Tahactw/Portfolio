import type { APIRoute } from 'astro';
import { education, profile } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /education.json — a machine-readable index of the published education
 * entries, generated at build time from the same validated content
 * accessors the pages use. The accessor already returns published entries
 * newest-first; sample-flagged seed entries are excluded again here so
 * this can never list an unpublished entry or drift from what the site
 * says. Companion to /projects.json, /certificates.json, /skills.json
 * and /experience.json. Single new file; no shared files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  const body = {
    name: profile.name,
    headline: profile.headline,
    url: url('/about'),
    education: education
      .filter((e) => !e.sample)
      .map((e) => ({
        id: e.id,
        qualification: e.qualification,
        institution: e.institution,
        ...(e.location ? { location: e.location } : {}),
        startDate: e.startDate,
        ...(e.endDate ? { endDate: e.endDate } : {}),
        ...(e.description ? { description: e.description } : {}),
        coursework: e.coursework,
      })),
  };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
