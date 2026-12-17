import type { APIRoute } from 'astro';
import { profile, projects } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /gallery.json — index of the cover and gallery images attached to
 * published, non-sample projects, with the project page each belongs to,
 * so tooling and image search can discover the media without scraping
 * project pages. Generated at build time from the same validated content
 * accessors the pages use; URLs are base-aware and absolute.
 * Single new file; no shared files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  const images = projects
    .filter((p) => !p.sample)
    .flatMap((p) => [
      { src: url(p.cover), kind: 'cover' as const, project: { id: p.id, title: p.title, url: url(`/projects/${p.id}/`) } },
      ...p.gallery.map((src) => ({
        src: url(src),
        kind: 'gallery' as const,
        project: { id: p.id, title: p.title, url: url(`/projects/${p.id}/`) },
      })),
    ]);

  const body = {
    name: profile.name,
    generatedAt: new Date().toISOString(),
    count: images.length,
    images,
  };
  return new Response(JSON.stringify(body, null, 2), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
