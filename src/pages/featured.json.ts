import type { APIRoute } from 'astro';
import { featuredCertificates, featuredProjects, profile } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /featured.json — a machine-readable index of the featured work the
 * homepage leads with, generated at build time from the same validated
 * content accessors the pages use. The accessors already apply the
 * published-only rule and the site ordering; sample-flagged seed entries
 * are excluded here so this can never showcase placeholder content.
 * Confidential projects keep their links suppressed, matching the pages.
 * Companion to /projects.json and /certificates.json. Single new file;
 * no shared files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  const body = {
    name: profile.name,
    headline: profile.headline,
    url: url('/'),
    featuredProjects: featuredProjects
      .filter((p) => !p.sample)
      .map((p) => ({
        id: p.id,
        title: p.title,
        tagline: p.tagline,
        category: p.category,
        tags: p.tags,
        stack: p.stack,
        status: p.status,
        startDate: p.startDate,
        endDate: p.endDate ?? null,
        url: url(`/projects/${p.id}`),
        cover: p.cover ? url(p.cover) : null,
        links: p.confidential ? [] : p.links,
      })),
    featuredCertificates: featuredCertificates
      .filter((c) => !c.sample)
      .map((c) => ({
        id: c.id,
        title: c.title,
        issuer: c.issuer,
        issueDate: c.issueDate,
        expiryDate: c.expiryDate ?? null,
        skills: c.skills,
        url: url('/certificates'),
        image: c.image ? url(c.image) : null,
      })),
  };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
