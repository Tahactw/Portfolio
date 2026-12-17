import type { APIRoute } from 'astro';
import { profile, projects } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /atom.xml — an Atom 1.0 feed of published projects, generated at build
 * time from the same validated content accessors the pages use, so it can
 * never list an unpublished project or drift from what the site says.
 * Companion to /rss.xml (#29) and /feed.json (#33) for readers that
 * prefer Atom. Hand-rolled XML (no new dependency); every interpolated
 * value is escaped. Entry dates are the project start dates — the only
 * honest date the content model carries; the feed <updated> is the newest
 * entry date, or the build time while no project is published yet.
 *
 * Single new file; no shared files touched. The autodiscovery
 * <link rel="alternate" type="application/atom+xml"> tag in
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
  const date = (iso: string) => new Date(`${iso}T00:00:00Z`).toISOString();

  const updated = projects.length
    ? date(projects.map((p) => p.startDate).sort().at(-1)!)
    : new Date().toISOString();

  const entries = projects.map((p) => {
    const link = url(`/projects/${p.id}`);
    const summary = [p.tagline, p.summary].filter(Boolean).join(' ');
    const categories = [p.category, ...p.tags]
      .map((c) => `    <category term="${escapeXml(c)}" />`)
      .join('\n');
    return [
      '  <entry>',
      `    <title>${escapeXml(p.title)}</title>`,
      `    <id>${escapeXml(link)}</id>`,
      `    <link rel="alternate" type="text/html" href="${escapeXml(link)}" />`,
      `    <published>${date(p.startDate)}</published>`,
      `    <updated>${date(p.startDate)}</updated>`,
      `    <summary>${escapeXml(summary)}</summary>`,
      categories,
      '  </entry>',
    ]
      .filter(Boolean)
      .join('\n');
  });

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="en">',
    `  <title>${escapeXml(`${profile.name} — ${profile.headline}`)}</title>`,
    `  <subtitle>${escapeXml(profile.shortBio)}</subtitle>`,
    `  <id>${escapeXml(url('/atom.xml'))}</id>`,
    `  <link rel="self" type="application/atom+xml" href="${escapeXml(url('/atom.xml'))}" />`,
    `  <link rel="alternate" type="text/html" href="${escapeXml(url('/'))}" />`,
    `  <updated>${updated}</updated>`,
    '  <author>',
    `    <name>${escapeXml(profile.name)}</name>`,
    `    <uri>${escapeXml(url('/'))}</uri>`,
    '  </author>',
    ...entries,
    '</feed>',
    '',
  ].join('\n');

  return new Response(body, {
    headers: { 'Content-Type': 'application/atom+xml; charset=utf-8' },
  });
};
