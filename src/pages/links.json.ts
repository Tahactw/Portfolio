import type { APIRoute } from 'astro';
import { profile } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /links.json — one machine-readable directory of every public way to
 * reach or follow the site's owner: the social profiles and email from
 * the validated profile record, plus the site's main pages. Generated
 * at build time from the same content accessors the pages use, so it
 * can never drift from what the site itself links to. Only public
 * contact fields are exposed; form configuration is deliberately
 * excluded. Companion to /profile.json (full public profile) and the
 * vCard endpoint; this is the skim layer for link-in-bio tools,
 * aggregators, and crawlers. Single new file; no shared files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  const socials = Object.entries(profile.socials)
    .filter((entry): entry is [string, string] => Boolean(entry[1]))
    .map(([network, href]) => ({ network, url: href }))
    .sort((a, b) => a.network.localeCompare(b.network));

  const pages = [
    { label: 'Home', url: url('/') },
    { label: 'About', url: url('/about') },
    { label: 'Projects', url: url('/projects') },
    { label: 'Certificates', url: url('/certificates') },
    { label: 'Resume', url: url('/resume') },
    { label: 'Contact', url: url('/contact') },
  ];

  const body = {
    name: profile.name,
    headline: profile.headline,
    email: profile.email,
    socials,
    pages,
  };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
