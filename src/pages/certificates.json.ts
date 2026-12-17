import type { APIRoute } from 'astro';
import { certificates, profile } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /certificates.json — a machine-readable index of the published
 * certificates, generated at build time from the same validated content
 * accessors the pages use, so it can never list an unpublished certificate
 * or drift from what the site says. Honesty rule (same as resume.astro and
 * /projects.json): sample-flagged seed entries are excluded until the
 * sample purge. Companion to /projects.json and /search.json. Single new
 * file; no shared files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  const body = {
    name: profile.name,
    headline: profile.headline,
    url: url('/certificates'),
    certificates: certificates
      .filter((c) => c.sample !== true)
      .map((c) => ({
        id: c.id,
        title: c.title,
        issuer: c.issuer,
        issueDate: c.issueDate,
        ...(c.expiryDate ? { expiryDate: c.expiryDate } : {}),
        ...(c.credentialId ? { credentialId: c.credentialId } : {}),
        skills: c.skills,
        featured: c.featured,
        image: url(c.image),
        url: url('/certificates'),
      })),
  };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
