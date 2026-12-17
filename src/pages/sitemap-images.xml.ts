import type { APIRoute } from 'astro';
import { certificates, profile, projects } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /sitemap-images.xml — Google image sitemap for the media the pages
 * actually show: each published, non-sample, non-confidential project's
 * cover + gallery on its detail page, certificate images on
 * /certificates/, and the profile photo on /about/ when set. Generated
 * at build time from the same validated content accessors the pages
 * use, with base-relative media refs resolved through withBase() so it
 * stays correct under a GitHub Pages project path. Single new file; no
 * shared files touched (robots.txt can reference it in a follow-up).
 */
const esc = (s: string): string =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const abs = (p: string): string => new URL(withBase(p), origin).href;

  const entries: { page: string; images: { loc: string; title: string }[] }[] = [];

  for (const project of projects) {
    if (project.sample || project.confidential) continue;
    const seen = new Set<string>();
    const images = [project.cover, ...project.gallery]
      .filter((src) => src && !seen.has(src) && seen.add(src))
      .map((src) => ({ loc: abs(src), title: project.title }));
    if (images.length) {
      entries.push({ page: abs(`/projects/${project.id}/`), images });
    }
  }

  const certImages = certificates
    .filter((c) => !c.sample && c.image)
    .map((c) => ({ loc: abs(c.image), title: `${c.title} — ${c.issuer}` }));
  if (certImages.length) {
    entries.push({ page: abs('/certificates/'), images: certImages });
  }

  if (profile.photo) {
    entries.push({
      page: abs('/about/'),
      images: [{ loc: abs(profile.photo), title: profile.name }],
    });
  }

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
    '        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...entries.flatMap((entry) => [
      '  <url>',
      `    <loc>${esc(entry.page)}</loc>`,
      ...entry.images.flatMap((image) => [
        '    <image:image>',
        `      <image:loc>${esc(image.loc)}</image:loc>`,
        `      <image:title>${esc(image.title)}</image:title>`,
        '    </image:image>',
      ]),
      '  </url>',
    ]),
    '</urlset>',
    '',
  ].join('\n');

  return new Response(body, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
