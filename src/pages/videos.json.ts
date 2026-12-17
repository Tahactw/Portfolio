import type { APIRoute } from 'astro';
import { profile, projects } from '../lib/content';

/**
 * /videos.json — every video attached to a published, non-sample,
 * non-confidential project, with its provider and a canonical watch
 * URL, so embeds and link checkers do not have to scrape project
 * pages. Generated at build time from the same validated content
 * accessors the pages use. Single new file; no shared files touched.
 */
export const GET: APIRoute = () => {
  const videos = projects
    .filter((p) => !p.sample && !p.confidential)
    .flatMap((p) =>
      p.videos.map((v) => ({
        projectId: p.id,
        projectTitle: p.title,
        provider: v.provider,
        id: v.id,
        label: v.label,
        watchUrl:
          v.provider === 'youtube'
            ? `https://www.youtube.com/watch?v=${v.id}`
            : `https://vimeo.com/${v.id}`,
      })),
    )
    .sort(
      (a, b) =>
        a.projectTitle.localeCompare(b.projectTitle) || a.label.localeCompare(b.label),
    );

  const body = { name: profile.name, count: videos.length, videos };
  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
