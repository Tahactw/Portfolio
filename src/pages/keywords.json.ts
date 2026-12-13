import type { APIRoute } from 'astro';
import {
  activeCategories,
  certificates,
  profile,
  projects,
  skillGroups,
} from '../lib/content';

/**
 * /keywords.json — one aggregated keyword index for search engines and
 * tools: every term the published, non-sample content actually uses
 * (project tags and stack, skill groups, certificate skills, and active
 * categories), deduplicated case-insensitively, with a usage count and
 * the sources each term came from. Generated at build time from the
 * same validated content accessors the pages use.
 * Single new file; no shared files touched.
 */
export const GET: APIRoute = () => {
  const terms = new Map<string, { keyword: string; count: number; sources: Set<string> }>();
  const add = (raw: string, source: string) => {
    const keyword = raw.trim();
    if (!keyword) return;
    const key = keyword.toLowerCase();
    const entry = terms.get(key) ?? { keyword, count: 0, sources: new Set<string>() };
    entry.count += 1;
    entry.sources.add(source);
    terms.set(key, entry);
  };

  for (const p of projects.filter((x) => !x.sample)) {
    p.tags.forEach((t) => add(t, 'project-tag'));
    p.stack.forEach((t) => add(t, 'project-stack'));
  }
  for (const g of skillGroups) g.skills.forEach((t) => add(t, 'skill-group'));
  for (const c of certificates.filter((x) => !x.sample)) {
    c.skills.forEach((t) => add(t, 'certificate-skill'));
  }
  activeCategories.forEach((t) => add(t, 'category'));

  const keywords = [...terms.values()]
    .map((e) => ({ keyword: e.keyword, count: e.count, sources: [...e.sources].sort() }))
    .sort((a, b) => b.count - a.count || a.keyword.localeCompare(b.keyword));

  const body = { name: profile.name, count: keywords.length, keywords };
  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
