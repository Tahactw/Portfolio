import type { APIRoute } from 'astro';
import { profile, experience, education, testimonials } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /organisations.json — machine-readable index of the organisations
 * behind the public record: employers from published experience,
 * institutions from published education, and organisations named by
 * published testimonials. Sample entries are excluded. Generated at
 * build time from the same validated content accessors the pages
 * use, so it can never drift from what the site itself shows.
 * Companion to /issuers.json (certificate issuers) and
 * /experience.json + /education.json (full entries); this is the
 * plain organisation inventory for aggregators and tools. Single
 * new file; no shared files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  type Entry = { name: string; kinds: Set<string>; roles: Set<string> };
  const byName = new Map<string, Entry>();
  const add = (name: string | undefined, kind: string, role?: string) => {
    const key = name?.trim();
    if (!key) return;
    const entry = byName.get(key) ?? { name: key, kinds: new Set(), roles: new Set() };
    entry.kinds.add(kind);
    if (role?.trim()) entry.roles.add(role.trim());
    byName.set(key, entry);
  };

  for (const item of experience.filter((e) => !e.sample)) {
    add(item.organisation, 'experience', item.role);
  }
  for (const item of education.filter((e) => !e.sample)) {
    add(item.institution, 'education', item.qualification);
  }
  for (const item of testimonials.filter((t) => !t.sample)) {
    add(item.organisation, 'testimonial');
  }

  const organisations = [...byName.values()]
    .map((entry) => ({
      name: entry.name,
      kinds: [...entry.kinds].sort(),
      roles: [...entry.roles].sort(),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

  const body = {
    name: profile.name,
    count: organisations.length,
    organisations,
    urls: { experience: url('/resume'), education: url('/about') },
  };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
