import type { APIRoute } from 'astro';
import {
  activeCategories,
  allProjectTags,
  certificateSkills,
  certificates,
  education,
  experience,
  featuredCertificates,
  featuredProjects,
  profile,
  projects,
  skillGroups,
  testimonials,
} from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /stats.json — aggregate counts for the published site, generated at
 * build time from the same validated content accessors the pages use.
 * The accessors already apply the published-only rule; sample-flagged
 * seed entries are excluded here so placeholder content never inflates
 * the numbers. Counts only — no entry bodies — with base-aware links
 * to the companion endpoints that carry the details. Single new file;
 * no shared files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;
  const count = <T extends { sample?: boolean }>(items: T[]) =>
    items.filter((i) => !i.sample).length;

  const body = {
    name: profile.name,
    headline: profile.headline,
    url: url('/'),
    counts: {
      projects: count(projects),
      featuredProjects: count(featuredProjects),
      certificates: count(certificates),
      featuredCertificates: count(featuredCertificates),
      experience: count(experience),
      education: count(education),
      testimonials: count(testimonials),
      skillGroups: skillGroups.length,
      skills: skillGroups.reduce((n, g) => n + g.skills.length, 0),
      projectTags: allProjectTags.length,
      activeCategories: activeCategories.length,
      certificateSkills: certificateSkills.length,
    },
    endpoints: {
      projects: url('/projects.json'),
      certificates: url('/certificates.json'),
      featured: url('/featured.json'),
      tags: url('/tags.json'),
      profile: url('/profile.json'),
      resume: url('/resume.json'),
    },
  };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
