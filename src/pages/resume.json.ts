import type { APIRoute } from 'astro';
import {
  certificates,
  education,
  experience,
  profile,
  projects,
  skillGroups,
} from '../lib/content';

/**
 * /resume.json — the published content collections rendered in the
 * JSON Resume format (https://jsonresume.org/schema), so recruiters'
 * tooling and other parsers can ingest the same data the /resume page
 * shows. Build-time only: everything comes from the validated,
 * published-only accessors in src/lib/content.ts, so an admin edit
 * rebuilds this file with the rest of the site. No field is invented —
 * optional content fields are omitted, never defaulted.
 */

const NETWORK_NAMES: Record<string, string> = {
  github: 'GitHub',
  linkedin: 'LinkedIn',
  x: 'X',
};

function usernameFrom(url: string): string | undefined {
  try {
    const segments = new URL(url).pathname.split('/').filter(Boolean);
    return segments.at(-1);
  } catch {
    return undefined;
  }
}

export const GET: APIRoute = ({ site }) => {
  const base = import.meta.env.BASE_URL.replace(/\/+$/, '');
  const origin = site ?? new URL('http://localhost:4321');
  const urlFor = (path: string) => new URL(`${base}${path}`, origin).href;

  const profiles = Object.entries(profile.socials)
    .filter((entry): entry is [string, string] => Boolean(entry[1]))
    .map(([network, url]) => ({
      network: NETWORK_NAMES[network] ?? network,
      ...(usernameFrom(url) ? { username: usernameFrom(url) } : {}),
      url,
    }));

  const resume = {
    $schema:
      'https://raw.githubusercontent.com/jsonresume/resume-schema/v1.0.0/schema.json',
    basics: {
      name: profile.name,
      label: profile.headline,
      email: profile.email,
      url: urlFor('/'),
      summary: profile.shortBio,
      location: { address: profile.location },
      profiles,
    },
    work: experience.map((item) => ({
      name: item.organisation,
      position: item.role,
      ...(item.location ? { location: item.location } : {}),
      startDate: item.startDate,
      ...(item.endDate ? { endDate: item.endDate } : {}),
      summary: item.description,
      highlights: item.highlights,
    })),
    education: education.map((item) => ({
      institution: item.institution,
      area: item.qualification,
      startDate: item.startDate,
      ...(item.endDate ? { endDate: item.endDate } : {}),
      courses: item.coursework,
    })),
    skills: skillGroups.map((group) => ({
      name: group.label,
      keywords: group.skills,
    })),
    projects: projects.map((project) => ({
      name: project.title,
      description: project.summary,
      startDate: project.startDate,
      ...(project.endDate ? { endDate: project.endDate } : {}),
      url: urlFor(`/projects/${project.id}/`),
      roles: [project.role],
      keywords: [...new Set([...project.tags, ...project.stack])],
      highlights: project.highlights,
    })),
    certificates: certificates.map((certificate) => ({
      name: certificate.title,
      issuer: certificate.issuer,
      date: certificate.issueDate,
    })),
    meta: {
      canonical: urlFor('/resume.json'),
      version: 'v1.0.0',
    },
  };

  return new Response(`${JSON.stringify(resume, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
