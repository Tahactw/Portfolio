import type { APIRoute } from 'astro';
import { profile, projects } from '../lib/content';

/**
 * /rss.xml — RSS 2.0 feed of published, non-sample, non-confidential
 * projects, newest start date first. Generated at build time from the
 * same validated content accessors the pages use, so the feed can never
 * drift from the site. Single new file; no shared files touched.
 * Agent 4 — Squad 1
 */
const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const GET: APIRoute = ({ site }) => {
  const base = import.meta.env.BASE_URL.replace(/\/+$/, '');
  const origin = site ?? new URL('http://localhost:4321');
  const abs = (path: string) => new URL(`${base}${path}`, origin).href;
  const items = projects
    .filter((p) => !p.sample && !p.confidential)
    .sort((a, b) => b.startDate.localeCompare(a.startDate))
    .map((p) => {
      const link = abs(`/projects/${p.id}/`);
      const pubDate = new Date(`${p.startDate}T00:00:00Z`).toUTCString();
      const categories = [p.category, ...p.tags]
        .map((c) => `      <category>${esc(c)}</category>`)
        .join('\n');
      return [
        '    <item>',
        `      <title>${esc(p.title)}</title>`,
        `      <link>${esc(link)}</link>`,
        `      <guid isPermaLink="true">${esc(link)}</guid>`,
        `      <pubDate>${pubDate}</pubDate>`,
        `      <description>${esc(p.summary || p.tagline)}</description>`,
        categories,
        '    </item>',
      ].join('\n');
    })
    .join('\n');
  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0">',
    '  <channel>',
    `    <title>${esc(profile.name)} — Projects</title>`,
    `    <link>${esc(abs('/projects/'))}</link>`,
    `    <description>${esc(profile.headline)}</description>`,
    '    <language>en</language>',
    items,
    '  </channel>',
    '</rss>',
    '',
  ].join('\n');
  return new Response(body, {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  });
};
