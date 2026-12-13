import type { APIRoute } from 'astro';
import { profile } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /availability.json — the public "can I hire / reach him" summary:
 * name, headline, location, current availability line, and the
 * contact channels the site itself publishes (email, socials,
 * contact page). Generated at build time from the same validated
 * profile accessor the pages use, so it can never drift from what
 * the site shows. The contact-form endpoint config is deliberately
 * excluded. Single new file; no shared files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  const body = {
    name: profile.name,
    headline: profile.headline,
    location: profile.location,
    availability: profile.availability,
    contact: {
      email: profile.email,
      page: url('/contact'),
      socials: profile.socials,
    },
    resume: url('/resume'),
  };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
