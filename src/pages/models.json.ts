import type { APIRoute } from 'astro';
import { profile, projects } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /models.json — index of the interactive 3D models attached to published,
 * non-sample projects: model file, poster, label, and the project page it
 * belongs to, so viewers and tooling can discover the .glb assets without
 * scraping project pages. Generated at build time from the same validated
 * content accessors the pages use; URLs are base-aware and absolute.
 * Single new file; no shared files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  const models = projects
    .filter((p) => !p.sample)
    .flatMap((p) =>
      p.models.map((m) => ({
        label: m.label,
        src: url(m.src),
        ...(m.poster ? { poster: url(m.poster) } : {}),
        project: { id: p.id, title: p.title, url: url(`/projects/${p.id}/`) },
      })),
    );

  const body = {
    name: profile.name,
    generatedAt: new Date().toISOString(),
    count: models.length,
    models,
  };
  return new Response(JSON.stringify(body, null, 2), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
