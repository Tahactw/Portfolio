import type { APIRoute } from 'astro';
import { education, profile } from '../lib/content';

/**
 * /institutions.json — published, non-sample education grouped by
 * institution: each institution with its qualifications, location (when
 * present), start/end dates and an ongoing flag (no end date). Institutions
 * are ordered by their most recent start date, newest first. Generated at
 * build time from the same validated content accessors the pages use.
 * Single new file; no shared files touched.
 */
export const GET: APIRoute = () => {
  const byInstitution = new Map<
    string,
    {
      institution: string;
      location?: string;
      qualifications: {
        educationId: string;
        qualification: string;
        startDate: string;
        endDate?: string;
        ongoing: boolean;
      }[];
    }
  >();
  for (const e of education.filter((item) => !item.sample)) {
    const entry = byInstitution.get(e.institution) ?? {
      institution: e.institution,
      location: e.location,
      qualifications: [],
    };
    if (!entry.location && e.location) entry.location = e.location;
    entry.qualifications.push({
      educationId: e.id,
      qualification: e.qualification,
      startDate: e.startDate,
      endDate: e.endDate,
      ongoing: !e.endDate,
    });
    byInstitution.set(e.institution, entry);
  }
  const institutions = [...byInstitution.values()]
    .map((entry) => ({
      institution: entry.institution,
      location: entry.location,
      qualificationCount: entry.qualifications.length,
      ongoing: entry.qualifications.some((q) => q.ongoing),
      qualifications: entry.qualifications,
    }))
    .sort((a, b) =>
      (b.qualifications[0]?.startDate ?? '').localeCompare(
        a.qualifications[0]?.startDate ?? '',
      ),
    );
  const body = {
    name: profile.name,
    count: institutions.length,
    institutions,
  };
  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
