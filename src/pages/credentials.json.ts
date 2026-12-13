import type { APIRoute } from 'astro';
import { certificates, profile } from '../lib/content';

/**
 * /credentials.json — verifiable-credential index for every published,
 * non-sample certificate (credential ID when present, issuer, issue/expiry
 * dates, skills), so recruiters and verification tools do not have to scrape
 * the certificates page. Generated at build time from the same validated
 * content accessors the pages use. Single new file; no shared files touched.
 */
export const GET: APIRoute = () => {
  const credentials = certificates
    .filter((c) => !c.sample)
    .map((c) => ({
      certificateId: c.id,
      title: c.title,
      issuer: c.issuer,
      credentialId: c.credentialId ?? null,
      issueDate: c.issueDate,
      expiryDate: c.expiryDate ?? null,
      skills: c.skills,
      featured: c.featured,
    }));
  const body = { name: profile.name, count: credentials.length, credentials };
  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
