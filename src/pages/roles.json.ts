import type { APIRoute } from 'astro';
import { experience, profile, projects } from '../lib/content';

/**
 * /roles.json — machine-readable roles index: every role named by
 * published, non-sample projects and experience entries, grouped by
 * role. Generated at build time from the same validated content
 * accessors the pages use, so it can never drift from what the site
 * shows. Single new file; no shared files touched.
 */
export const GET: APIRoute = () => {
  const byRole = new Map<string, { source: string; id: string; label: string }[]>();
  const add = (role: string | undefined, entry: { source: string; id: string; label: string }) => {
    const key = role?.trim();
    if (!key) return;
    const list = byRole.get(key) ?? [];
    list.push(entry);
    byRole.set(key, list);
  };

  for (const p of projects) {
    if (!p.sample) add(p.role, { source: 'project', id: p.id, label: p.title });
  }
  for (const e of experience) {
    if (!e.sample) add(e.role, { source: 'experience', id: e.id, label: e.organisation });
  }

  const roles = [...byRole.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([role, entries]) => ({ role, count: entries.length, entries }));

  const body = {
    name: profile.name,
    count: roles.length,
    roles,
  };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
