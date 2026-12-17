import type { APIRoute } from 'astro';
import { profile, projects } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /feed.json — a JSON Feed 1.1 of published projects, generated at build
 * time from the same validated content accessors the pages use, so it can
 * never list an unpublished project or drift from what the site says.
 * Companion to /rss.xml (#29) for feed readers that prefer JSON.
 * Item dates are the project start dates — the only honest date the
 * content model carries.
 *
 * Single new file; no shared files touched. The autodiscovery
 * <link rel="alternate" type="application/feed+json"> tag in
 * BaseLayout.astro is a deliberate follow-up once the OG-graft PR (#26)
 * merges, so this slice cannot collide with it.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  const feed = {
    version: 'https://jsonfeed.org/version/1.1',
    title: `${profile.name} — ${profile.headline}`,
    home_page_url: url('/'),
    feed_url: url('/feed.json'),
    description: profile.shortBio,
    language: 'en',
    authors: [{ name: profile.name, url: url('/') }],
    items: projects.map((p) => ({
      id: url(`/projects/${p.id}`),
      url: url(`/projects/${p.id}`),
      title: p.title,
      summary: [p.tagline, p.summary].filter(Boolean).join(' '),
      date_published: new Date(`${p.startDate}T00:00:00Z`).toISOString(),
      tags: [p.category, ...p.tags],
      ...(p.cover ? { image: url(p.cover) } : {}),
    })),
  };

  return new Response(JSON.stringify(feed, null, 2) + '\n', {
    headers: { 'Content-Type': 'application/feed+json; charset=utf-8' },
  });
};
