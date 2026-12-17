import type { APIRoute } from 'astro';
import { profile } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /vcard.vcf — a downloadable vCard (3.0, for widest address-book support)
 * generated at build time from the same validated profile the pages use, so
 * it can never drift from what the site publishes: only the name, headline,
 * location, email and socials already shown on the site are included.
 * Single new file; no layout or shared-file changes needed. A "Save contact"
 * link on the contact page is a follow-up once this lands.
 */

/** RFC 6350 §3.4 text escaping. */
function esc(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

/** RFC 6350 §3.2 line folding: max 75 octets per line, never split a character. */
function fold(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = '';
  for (const ch of line) {
    if (enc.encode(current + ch).length > 75) {
      parts.push(current);
      current = ` ${ch}`;
    } else {
      current += ch;
    }
  }
  parts.push(current);
  return parts.join('\r\n');
}

export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  const nameParts = profile.name.trim().split(/\s+/);
  const family = nameParts.length > 1 ? (nameParts[nameParts.length - 1] ?? '') : '';
  const given = nameParts.slice(0, -1).join(' ') || profile.name;

  const lines: string[] = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${esc(profile.name)}`,
    `N:${esc(family)};${esc(given)};;;`,
    `TITLE:${esc(profile.headline)}`,
    `ADR;TYPE=WORK:;;;${esc(profile.location)};;;`,
    `EMAIL;TYPE=INTERNET:${esc(profile.email)}`,
    `URL:${url('/')}`,
  ];
  if (profile.socials.github) lines.push(`X-SOCIALPROFILE;TYPE=github:${profile.socials.github}`);
  if (profile.socials.linkedin) lines.push(`X-SOCIALPROFILE;TYPE=linkedin:${profile.socials.linkedin}`);
  if (profile.socials.x) lines.push(`X-SOCIALPROFILE;TYPE=twitter:${profile.socials.x}`);
  const note = [profile.shortBio, profile.availability].filter(Boolean).join(' ');
  if (note) lines.push(`NOTE:${esc(note)}`);
  lines.push(`REV:${new Date().toISOString()}`);
  lines.push('END:VCARD');

  const slug = profile.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return new Response(`${lines.map(fold).join('\r\n')}\r\n`, {
    headers: {
      'Content-Type': 'text/vcard; charset=utf-8',
      'Content-Disposition': `attachment; filename="${slug || 'contact'}.vcf"`,
    },
  });
};
