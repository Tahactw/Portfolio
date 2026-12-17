import type { APIRoute } from 'astro';
import { certificates, profile } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /issuers.json — machine-readable certificate-issuer index: every
 * issuer of a published, non-sample certificate, with the certificates
 * it issued. Generated at build time from the same validated content
 * accessors the pages use, so it can never drift from what the site
 * shows. Sorted by certificate count, then name; certificates newest
 * first (the accessor's order). Base-aware absolute URLs.
 * Single new file; no shared files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  interface CertificateRef {
    id: string;
    title: string;
    issueDate: string;
    expiryDate?: string;
    featured: boolean;
    skills: string[];
    url: string;
  }

  const byIssuer = new Map<string, CertificateRef[]>();
  for (const c of certificates.filter((c) => !c.sample)) {
    const issuer = c.issuer.trim();
    if (!issuer) continue;
    const list = byIssuer.get(issuer) ?? [];
    list.push({
      id: c.id,
      title: c.title,
      issueDate: c.issueDate,
      ...(c.expiryDate ? { expiryDate: c.expiryDate } : {}),
      featured: c.featured,
      skills: c.skills,
      url: url('/certificates'),
    });
    byIssuer.set(issuer, list);
  }

  const issuers = [...byIssuer.entries()]
    .map(([name, certs]) => ({ name, certificateCount: certs.length, certificates: certs }))
    .sort((a, b) => b.certificateCount - a.certificateCount || a.name.localeCompare(b.name));

  const body = { name: profile.name, count: issuers.length, issuers };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
