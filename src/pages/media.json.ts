import type { APIRoute } from 'astro';
import { certificates, profile, projects } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /media.json — machine-readable index of the public media the site
 * itself shows: cover/gallery/model/poster assets of published,
 * non-sample, non-confidential projects, certificate images, and the
 * profile photo/resume when set. Generated at build time from the
 * same validated content accessors the pages use, so it can never
 * drift from what the site shows. Base-aware absolute URLs; each
 * entry names its owner and the page it appears on. Single new
 * file; no shared files touched.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;

  interface Entry {
    kind: 'cover' | 'gallery' | 'model' | 'poster' | 'certificate' | 'photo' | 'resume';
    ownerType: 'project' | 'certificate' | 'profile';
    ownerId: string;
    ownerTitle: string;
    label?: string;
    src: string;
    page: string;
  }

  const entries: Entry[] = [];

  for (const p of projects.filter((p) => !p.sample && !p.confidential)) {
    const page = url(`/projects/${p.id}`);
    const base = { ownerType: 'project' as const, ownerId: p.id, ownerTitle: p.title, page };
    if (p.cover) entries.push({ ...base, kind: 'cover', src: url(p.cover) });
    for (const src of p.gallery) entries.push({ ...base, kind: 'gallery', src: url(src) });
    for (const m of p.models) {
      entries.push({ ...base, kind: 'model', label: m.label, src: url(m.src) });
      if (m.poster) entries.push({ ...base, kind: 'poster', label: m.label, src: url(m.poster) });
    }
  }

  for (const c of certificates.filter((c) => !c.sample)) {
    if (c.image) {
      entries.push({
        kind: 'certificate',
        ownerType: 'certificate',
        ownerId: c.id,
        ownerTitle: c.title,
        src: url(c.image),
        page: url('/certificates'),
      });
    }
  }

  const profileBase = {
    ownerType: 'profile' as const,
    ownerId: 'profile',
    ownerTitle: profile.name,
    page: url('/about'),
  };
  if (profile.photo) entries.push({ ...profileBase, kind: 'photo', src: url(profile.photo) });
  if (profile.resumeFile) {
    entries.push({ ...profileBase, kind: 'resume', page: url('/resume'), src: url(profile.resumeFile) });
  }

  const body = { name: profile.name, count: entries.length, media: entries };

  return new Response(`${JSON.stringify(body, null, 2)}\n`, {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
