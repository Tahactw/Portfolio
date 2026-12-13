import type { APIRoute } from 'astro';
import { profile, projects } from '../lib/content';

/**
 * /metrics.json — machine-readable metrics index: every metric named by
 * published, non-sample projects, grouped by metric label. Generated at
 * build time from the same validated content accessors the pages use, so
 * it can never drift from what the site shows. Single new file; no
 * shared files touched.
 */
export const GET: APIRoute = () => {
  const byLabel = new Map<string, { projectId: string; projectTitle: string; value: string }[]>();
  for (const p of projects) {
    if (p.sample) continue;
    for (const m of p.metrics) {
      const label = m.label?.trim();
      if (!label) continue;
      const list = byLabel.get(label) ?? [];
      list.push({ projectId: p.id, projectTitle: p.title, value: m.value });
      byLabel.set(label, list);
    }
  }

  const metrics = [...byLabel.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([label, entries]) => ({ label, count: entries.length, entries }));

  const body = {
    name: profile.name,
    count: metrics.length,
    metrics,
  };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
