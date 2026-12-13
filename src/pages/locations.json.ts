import type { APIRoute } from 'astro';
import { education, experience, profile } from '../lib/content';

/**
 * /locations.json — machine-readable locations index: the profile
 * location plus every location named by published, non-sample
 * experience and education entries, grouped by location. Generated
 * at build time from the same validated content accessors the pages
 * use, so it can never drift from what the site shows. Single new
 * file; no shared files touched.
 */
export const GET: APIRoute = () => {
  const byLocation = new Map<string, { source: string; id: string; label: string }[]>();
  const add = (location: string | undefined, entry: { source: string; id: string; label: string }) => {
    const key = location?.trim();
    if (!key) return;
    const list = byLocation.get(key) ?? [];
    list.push(entry);
    byLocation.set(key, list);
  };

  add(profile.location, { source: 'profile', id: 'profile', label: profile.name });
  for (const e of experience) {
    if (!e.sample) add(e.location, { source: 'experience', id: e.id, label: `${e.role} — ${e.organisation}` });
  }
  for (const e of education) {
    if (!e.sample) add(e.location, { source: 'education', id: e.id, label: `${e.qualification} — ${e.institution}` });
  }

  const locations = [...byLocation.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([location, entries]) => ({ location, count: entries.length, entries }));

  const body = {
    name: profile.name,
    count: locations.length,
    locations,
  };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
