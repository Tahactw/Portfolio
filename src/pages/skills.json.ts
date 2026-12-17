import type { APIRoute } from 'astro';
import { profile, skillGroups } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /skills.json — a machine-readable index of the published skill groups,
 * generated at build time from the same validated content accessors the
 * pages use. Skill groups have no `published` flag: the accessor already
 * excludes sample-flagged seed groups, so this can never list an
 * unpublished group or drift from what the site says. Companion to
 * /projects.json and /certificates.json. Single new file; no shared
 * files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  const body = {
    name: profile.name,
    headline: profile.headline,
    url: url('/about'),
    skillGroups: skillGroups.map((g) => ({
      id: g.id,
      label: g.label,
      skills: g.skills,
      order: g.order,
    })),
  };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
