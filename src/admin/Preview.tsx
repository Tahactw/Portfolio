/**
 * The preview tab. For projects it renders the real ProjectArticle — the
 * same component the build renders statically — with the same markdown
 * pipeline, inside the site's global styles. Other collections get a
 * faithful reproduction of their public markup.
 */
import { useEffect, useMemo, useRef } from 'react';
import type { CollectionSpec } from './schema';
import type { Item } from './store';
import type { Project } from '../lib/types';
import ProjectArticle from '../components/react/ProjectArticle';
import { renderMarkdown } from '../lib/markdown';
import { wireProjectMedia } from '../lib/media-wire';

/* "+ Add highlight" appends a blank row, and a blank repeat row is all
   empty strings; the public build rejects both (validate.ts strArr /
   required sub-fields), so preview must not render them as empty
   bullets, chips, metric rows or link pills. Partially filled rows
   stay — they show work in progress. */
function cleanStrings(v: unknown): string[] {
  return Array.isArray(v)
    ? v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    : [];
}

function hasText(...vals: unknown[]): boolean {
  return vals.some((v) => typeof v === 'string' && v.trim().length > 0);
}

export default function Preview({ spec, value }: { spec: CollectionSpec; value: Item }) {
  const ref = useRef<HTMLDivElement>(null);

  const project = useMemo(() => {
    if (spec.name !== 'projects') return null;
    // fill the gaps a half-finished form leaves so preview never crashes
    return {
      id: String(value['id'] ?? 'preview'),
      title: String(value['title'] ?? '') || 'Untitled project',
      tagline: String(value['tagline'] ?? ''),
      summary: String(value['summary'] ?? ''),
      body: String(value['body'] ?? ''),
      role: String(value['role'] ?? ''),
      teamSize: typeof value['teamSize'] === 'number' ? (value['teamSize'] as number) : undefined,
      startDate: String(value['startDate'] ?? '') || new Date().toISOString().slice(0, 10),
      endDate: value['endDate'] ? String(value['endDate']) : undefined,
      status: (value['status'] as Project['status']) ?? 'in-progress',
      category: String(value['category'] ?? ''),
      tags: cleanStrings(value['tags']),
      stack: cleanStrings(value['stack']),
      cover: String(value['cover'] ?? ''),
      gallery: cleanStrings(value['gallery']),
      models: ((value['models'] as Project['models']) ?? []).filter(
        (m) => m && hasText(m.src, m.label, m.poster),
      ),
      videos: ((value['videos'] as Project['videos']) ?? []).filter(
        (v) => v && hasText(v.id, v.label),
      ),
      links: ((value['links'] as Project['links']) ?? []).filter(
        (l) => l && hasText(l.label, l.url),
      ),
      metrics: ((value['metrics'] as Project['metrics']) ?? []).filter(
        (m) => m && hasText(m.label, m.value),
      ),
      highlights: cleanStrings(value['highlights']),
      featured: value['featured'] === true,
      confidential: value['confidential'] === true,
      order: Number(value['order'] ?? 0),
      published: value['published'] === true,
    } satisfies Project;
  }, [spec.name, value]);

  const bodyHtml = useMemo(
    () => (project ? renderMarkdown(project.body) : ''),
    [project],
  );

  useEffect(() => {
    if (ref.current) wireProjectMedia(ref.current);
  });

  if (project) {
    return (
      <div ref={ref}>
        {!project.cover && (
          <p className="mono text-[0.75rem] text-accent-text mb-6">
            No cover image yet — the live page requires one before this can be saved.
          </p>
        )}
        <ProjectArticle project={project} bodyHtml={bodyHtml} enableViewTransitions={false} />
      </div>
    );
  }

  // Non-project collections: reproduce the public rendering compactly.
  const highlights = cleanStrings(value['highlights']);
  const skills = cleanStrings(value['skills']);
  return (
    <div className="max-w-2xl">
      {spec.name === 'testimonials' ? (
        <figure className="border-l-2 border-accent pl-5 py-1">
          <blockquote className="text-[0.98rem] leading-relaxed">
            “{String(value['quote'] ?? '')}”
          </blockquote>
          <figcaption className="mono text-[0.75rem] text-muted mt-4">
            {String(value['author'] ?? '')} — {String(value['title'] ?? '')}
            {value['organisation'] ? `, ${String(value['organisation'])}` : ''}
          </figcaption>
        </figure>
      ) : (
        <div>
          <p className="mono text-[0.72rem] text-muted uppercase tracking-widest mono-nums">
            {String(value['startDate'] ?? value['issueDate'] ?? '')}
            {value['endDate'] ? ` — ${String(value['endDate'])}` : ''}
          </p>
          <h3 className="font-semibold text-[1.05rem] mt-1.5">
            {String(value[spec.titleKey] ?? '')}
            {spec.subtitleKey && value[spec.subtitleKey]
              ? ` — ${String(value[spec.subtitleKey])}`
              : ''}
          </h3>
          {typeof value['description'] === 'string' && value['description'] && (
            <p className="text-muted text-[0.95rem] mt-2">{value['description']}</p>
          )}
          {highlights.length > 0 && (
            <ul className="mt-3 space-y-1.5">
              {highlights.map((h, i) => (
                <li key={`${h}-${i}`} className="flex gap-3 text-[0.95rem]">
                  <span className="text-accent-text mono select-none" aria-hidden="true">
                    —
                  </span>
                  <span>{h}</span>
                </li>
              ))}
            </ul>
          )}
          {skills.length > 0 && (
            <ul className="flex flex-wrap gap-1.5 mt-3">
              {skills.map((s, i) => (
                <li key={`${s}-${i}`} className="mono text-[0.72rem] text-muted border hairline rounded px-2 py-0.5">
                  {s}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
