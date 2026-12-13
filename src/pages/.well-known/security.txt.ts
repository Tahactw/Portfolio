import type { APIRoute } from 'astro';
import { profile } from '../../lib/content';
import { withBase } from '../../lib/paths';

/**
 * /.well-known/security.txt — the RFC 9116 convention: where a security
 * researcher should report a vulnerability in this site. Generated at
 * build time from the same validated profile the contact page uses, so
 * the contact address can never drift from what the site publishes.
 * Single new file; no layout or shared-file changes needed — the
 * endpoint is discoverable at the conventional well-known path.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  // RFC 9116 requires an Expires field less than a year out; derive it
  // from the build date so every deploy refreshes the window.
  const expires = new Date();
  expires.setUTCFullYear(expires.getUTCFullYear() + 1);

  const lines = [
    `Contact: mailto:${profile.email}`,
    `Contact: ${url('/contact')}`,
    `Expires: ${expires.toISOString().replace(/\.\d{3}Z$/, 'Z')}`,
    'Preferred-Languages: en',
    `Canonical: ${url('/.well-known/security.txt')}`,
    '',
  ];

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
