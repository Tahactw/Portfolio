import type { APIRoute } from 'astro';
import { profile, projects, certificates, experience, skillGroups } from '../lib/content';
import { withBase } from '../lib/paths';

/**
 * /llms.txt — a plain-text map of the site for language models and other
 * automated readers (llmstxt.org convention). Generated at build time from
 * the same validated content accessors the pages use, so it can never list
 * an unpublished project or drift from what the site actually says.
 * Single new file; no layout or shared-file changes needed — the endpoint
 * is discoverable at the conventional root path.
 */
export const GET: APIRoute = ({ site }) => {
  const origin = site ?? new URL('http://localhost:4321');
  const url = (p: string) => new URL(withBase(p), origin).href;
  const lines: string[] = [];

  lines.push(`# ${profile.name}`);
  lines.push('');
  lines.push(`> ${profile.headline}. ${profile.shortBio}`);
  lines.push('');
  lines.push(`- Location: ${profile.location}`);
  if (profile.availability) lines.push(`- Availability: ${profile.availability}`);
  lines.push(`- Contact: ${url('/contact')}`);
  if (profile.socials.github) lines.push(`- GitHub: ${profile.socials.github}`);
  if (profile.socials.linkedin) lines.push(`- LinkedIn: ${profile.socials.linkedin}`);
  lines.push('');

  lines.push('## Pages');
  lines.push('');
  lines.push(`- [Home](${url('/')}): introduction and featured work`);
  lines.push(`- [Projects](${url('/projects')}): all published projects`);
  lines.push(`- [About](${url('/about')}): background and approach`);
  lines.push(`- [Certificates](${url('/certificates')}): verified credentials`);
  lines.push(`- [Resume](${url('/resume')}): printable resume`);
  lines.push(`- [Contact](${url('/contact')}): get in touch`);
  lines.push('');

  if (projects.length > 0) {
    lines.push('## Projects');
    lines.push('');
    for (const p of projects) {
      const detail = [p.tagline, p.summary].filter(Boolean).join(' ');
      lines.push(`- [${p.title}](${url(`/projects/${p.id}`)}): ${detail}`);
    }
    lines.push('');
  }

  if (experience.length > 0) {
    lines.push('## Experience');
    lines.push('');
    for (const e of experience) {
      lines.push(`- ${e.role}, ${e.organisation} (${e.startDate} — ${e.endDate ?? 'present'})`);
    }
    lines.push('');
  }

  if (certificates.length > 0) {
    lines.push('## Certificates');
    lines.push('');
    for (const c of certificates) {
      lines.push(`- ${c.title} — ${c.issuer} (${c.issueDate})`);
    }
    lines.push('');
  }

  if (skillGroups.length > 0) {
    lines.push('## Skills');
    lines.push('');
    for (const g of skillGroups) {
      lines.push(`- ${g.label}: ${g.skills.join(', ')}`);
    }
    lines.push('');
  }

  return new Response(lines.join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
