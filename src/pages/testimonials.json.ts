import type { APIRoute } from 'astro';
import { profile, testimonials } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /testimonials.json — a machine-readable index of the published
 * testimonials, generated at build time from the same validated content
 * accessors the pages use. The accessor already returns published entries
 * only; sample-flagged seed entries are excluded again here so this can
 * never list an unpublished testimonial or drift from what the site says.
 * Companion to /projects.json, /certificates.json, /skills.json,
 * /experience.json and /education.json. Single new file; no shared
 * files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  const body = {
    name: profile.name,
    headline: profile.headline,
    url: url('/about'),
    testimonials: testimonials
      .filter((t) => !t.sample)
      .map((t) => ({
        id: t.id,
        quote: t.quote,
        author: t.author,
        title: t.title,
        ...(t.organisation ? { organisation: t.organisation } : {}),
        ...(t.link ? { link: t.link } : {}),
      })),
  };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
