import type { APIRoute } from 'astro';
import { certificates, profile, projects } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * Build-time static search index at /search.json.
 *
 * One entry per searchable destination: the static pages, every published
 * non-sample project, and every published non-sample certificate. Entries
 * come from the validated accessors in src/lib/content.ts, so the index can
 * never list work the site itself does not show, and it rebuilds whenever
 * the admin panel edits the content files. Admin and 404 are deliberately
 * absent, matching the sitemap filter. URLs are base-aware absolute paths,
 * ready for a future client-side search box to fetch and filter locally —
 * no server, no third-party search service.
 */
interface SearchEntry {
  type: 'page' | 'project' | 'certificate';
  title: string;
  url: string;
  description: string;
  tags: string[];
}

export const GET: APIRoute = () => {
  const pages: SearchEntry[] = [
    {
      type: 'page',
      title: profile.name,
      url: withBase('/'),
      description: profile.headline,
      tags: profile.categories,
    },
    {
      type: 'page',
      title: 'Projects',
      url: withBase('/projects'),
      description: `Selected work by ${profile.name} — ${profile.categories.join(', ')}.`,
      tags: profile.categories,
    },
    {
      type: 'page',
      title: 'Certificates',
      url: withBase('/certificates'),
      description: `Certificates and credentials held by ${profile.name}.`,
      tags: [],
    },
    {
      type: 'page',
      title: 'About',
      url: withBase('/about'),
      description: profile.shortBio,
      tags: [],
    },
    {
      type: 'page',
      title: 'Resume',
      url: withBase('/resume'),
      description: `${profile.name} — ${profile.headline}. ${profile.availability}.`,
      tags: [],
    },
    {
      type: 'page',
      title: 'Contact',
      url: withBase('/contact'),
      description: `Contact ${profile.name} in ${profile.location}. ${profile.availability}.`,
      tags: [],
    },
  ];

  const projectEntries: SearchEntry[] = projects
    .filter((p) => !p.sample)
    .map((p) => ({
      type: 'project',
      title: p.title,
      url: withBase(`/projects/${p.id}`),
      description: p.tagline || p.summary,
      tags: [...new Set([p.category, ...p.tags, ...p.stack])],
    }));

  const certificateEntries: SearchEntry[] = certificates
    .filter((c) => !c.sample)
    .map((c) => ({
      type: 'certificate',
      title: c.title,
      url: withBase('/certificates'),
      description: `Issued by ${c.issuer}.`,
      tags: c.skills,
    }));

  const body = JSON.stringify(
    {
      generatedFrom: 'src/content (validated accessors in src/lib/content.ts)',
      entries: [...pages, ...projectEntries, ...certificateEntries],
    },
    null,
    2,
  );

  return new Response(`${body}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
