import type { APIRoute } from 'astro';
import { profile } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /humans.txt — the humanstxt.org convention: who made this site, in plain
 * text for anyone curious enough to look. Generated at build time from the
 * same validated profile the pages use, so it can never drift from what the
 * site actually says or list contact details the profile does not publish.
 * Single new file; no layout or shared-file changes needed — the endpoint
 * is discoverable at the conventional root path.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;
  const lines: string[] = [];

  lines.push('/* TEAM */');
  lines.push('');
  lines.push(`  Name: ${profile.name}`);
  lines.push(`  Role: ${profile.headline}`);
  lines.push(`  Location: ${profile.location}`);
  if (profile.availability) lines.push(`  Availability: ${profile.availability}`);
  lines.push(`  Contact: ${url('/contact')}`);
  if (profile.socials.github) lines.push(`  GitHub: ${profile.socials.github}`);
  if (profile.socials.linkedin) lines.push(`  LinkedIn: ${profile.socials.linkedin}`);
  if (profile.socials.x) lines.push(`  X: ${profile.socials.x}`);
  lines.push('');

  lines.push('/* SITE */');
  lines.push('');
  lines.push(`  Home: ${url('/')}`);
  lines.push(`  Projects: ${url('/projects')}`);
  lines.push(`  About: ${url('/about')}`);
  lines.push(`  Sitemap: ${url('/sitemap-index.xml')}`);
  lines.push('');

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
