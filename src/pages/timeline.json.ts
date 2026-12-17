import type { APIRoute } from 'astro';
import {
  certificates,
  education,
  experience,
  profile,
  projects,
} from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /timeline.json — one chronological, machine-readable timeline merging
 * every dated collection the site publishes: experience, education,
 * certificates, and projects, newest first. Generated at build time from
 * the same validated content accessors the pages use, so it can never
 * list unpublished work or drift from what the site says. Honesty rule
 * (same as /projects.json): sample-flagged seed entries are excluded
 * until the sample purge. Companion to /experience.json,
 * /education.json, /certificates.json and /projects.json, which carry
 * the full record for each entry; this endpoint is the skim layer that
 * interleaves them. Single new file; no shared files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  interface TimelineEntry {
    type: 'experience' | 'education' | 'certificate' | 'project';
    id: string;
    date: string;
    endDate?: string;
    title: string;
    subtitle: string;
    url: string;
  }

  const entries: TimelineEntry[] = [
    ...experience
      .filter((e) => e.sample !== true)
      .map((e) => ({
        type: 'experience' as const,
        id: e.id,
        date: e.startDate,
        ...(e.endDate ? { endDate: e.endDate } : {}),
        title: e.role,
        subtitle: e.organisation,
        url: url('/about'),
      })),
    ...education
      .filter((e) => e.sample !== true)
      .map((e) => ({
        type: 'education' as const,
        id: e.id,
        date: e.startDate,
        ...(e.endDate ? { endDate: e.endDate } : {}),
        title: e.qualification,
        subtitle: e.institution,
        url: url('/about'),
      })),
    ...certificates
      .filter((c) => c.sample !== true)
      .map((c) => ({
        type: 'certificate' as const,
        id: c.id,
        date: c.issueDate,
        ...(c.expiryDate ? { endDate: c.expiryDate } : {}),
        title: c.title,
        subtitle: c.issuer,
        url: url('/certificates'),
      })),
    ...projects
      .filter((p) => p.sample !== true)
      .map((p) => ({
        type: 'project' as const,
        id: p.id,
        date: p.startDate,
        ...(p.endDate ? { endDate: p.endDate } : {}),
        title: p.title,
        subtitle: p.category,
        url: url(`/projects/${p.id}`),
      })),
  ].sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));

  const body = {
    name: profile.name,
    headline: profile.headline,
    url: url('/about'),
    count: entries.length,
    entries,
  };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
