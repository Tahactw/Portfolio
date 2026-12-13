import type { APIRoute } from 'astro';
import { profile } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /profile.json — a machine-readable copy of the public profile,
 * generated at build time from the same validated content accessor the
 * pages use, so it can never drift from what the site says. Only fields
 * already shown on the site are included; form-submission config is
 * deliberately excluded. Companion to /projects.json,
 * /certificates.json, /skills.json, /experience.json, /education.json
 * and /testimonials.json. Single new file; no shared files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  const body = {
    name: profile.name,
    headline: profile.headline,
    location: profile.location,
    availability: profile.availability,
    shortBio: profile.shortBio,
    longBio: profile.longBio,
    email: profile.email,
    socials: Object.fromEntries(
      Object.entries(profile.socials).filter(([, v]) => Boolean(v)),
    ),
    categories: profile.categories,
    url: url('/about'),
    contactUrl: url('/contact'),
    resumeUrl: url('/resume'),
  };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
