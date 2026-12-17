import type { APIRoute } from 'astro';
import { profile, projects } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /pages.json — machine-readable index of the site's public pages:
 * the fixed pages (home, about, projects, certificates, resume,
 * contact) plus one entry per published, non-sample project detail
 * page. Generated at build time from the same validated content
 * accessors the pages use, so it can never drift from what the site
 * itself shows. Companion to /sitemap.txt (crawler format) and
 * /search.json (content index); this is the plain page inventory
 * for aggregators, link checkers, and tools. Single new file; no
 * shared files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  const fixed = [
    { path: '/', title: profile.name, type: 'home' },
    { path: '/about', title: 'About', type: 'page' },
    { path: '/projects', title: 'Projects', type: 'index' },
    { path: '/certificates', title: 'Certificates', type: 'page' },
    { path: '/resume', title: 'Resume', type: 'page' },
    { path: '/contact', title: 'Contact', type: 'page' },
  ];

  const projectPages = projects
    .filter((p) => !p.sample)
    .map((p) => ({
      path: `/projects/${p.id}`,
      title: p.title,
      type: 'project',
    }));

  const pages = [...fixed, ...projectPages].map((page) => ({
    ...page,
    url: url(page.path),
  }));

  const body = {
    name: profile.name,
    count: pages.length,
    pages,
  };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
