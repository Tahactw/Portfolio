import type { APIRoute } from 'astro';
import { profile, projects } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /rss.xml — an RSS 2.0 feed of published projects, generated at build
 * time from the same validated content accessors the pages use, so it can
 * never list an unpublished project or drift from what the site says.
 * Hand-rolled XML (no new dependency); every interpolated value is
 * escaped. Item dates are the project start dates — the only honest
 * date the content model carries.
 *
 * Single new file; no shared files touched. The autodiscovery
 * <link rel="alternate" type="application/rss+xml"> tag in
 * BaseLayout.astro is a deliberate follow-up once the OG-graft PR (#26)
 * merges, so this slice cannot collide with it.
 */
function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  const items = projects.map((p) => {
    const link = url(`/projects/${p.id}`);
    const description = [p.tagline, p.summary].filter(Boolean).join(' ');
    const pubDate = new Date(`${p.startDate}T00:00:00Z`).toUTCString();
    const categories = [p.category, ...p.tags]
      .map((c) => `      <category>${escapeXml(c)}</category>`)
      .join('\n');
    return [
      '    <item>',
      `      <title>${escapeXml(p.title)}</title>`,
      `      <link>${escapeXml(link)}</link>`,
      `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
      `      <pubDate>${pubDate}</pubDate>`,
      `      <description>${escapeXml(description)}</description>`,
      categories,
      '    </item>',
    ]
      .filter(Boolean)
      .join('\n');
  });

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    `    <title>${escapeXml(`${profile.name} — ${profile.headline}`)}</title>`,
    `    <link>${escapeXml(url('/'))}</link>`,
    `    <description>${escapeXml(profile.shortBio)}</description>`,
    '    <language>en</language>',
    `    <atom:link href="${escapeXml(url('/rss.xml'))}" rel="self" type="application/rss+xml" />`,
    ...items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');

  return new Response(body, {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  });
};
