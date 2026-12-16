/**
 * The complete rendering of a project case study. The public page
 * (src/pages/projects/[id].astro) renders this statically at build time;
 * the admin preview renders the identical component in the browser —
 * so "preview matches live" is true by construction, not by imitation.
 */
import type { Project } from '../../lib/types';
import { withBase, dateSpan, PROJECT_STATUS_LABEL } from '../../lib/paths';
import { responsiveSrcSet, COVER_SIZES, GALLERY_SIZES } from '../../lib/responsive';

const LINK_KIND_LABEL: Record<string, string> = {
  repo: 'Code',
  demo: 'Demo',
  paper: 'Paper',
  other: 'Link',
};

/** React 18 renders srcSet/fetchPriority verbatim (camelCase) with a
 * console warning; spreading the lowercase HTML names emits valid
 * attributes in both the static build and the admin preview. */
interface ResponsiveImgAttrs extends React.ImgHTMLAttributes<HTMLImageElement> {
  srcset?: string;
  fetchpriority?: 'high' | 'low' | 'auto';
}

export interface ProjectArticleProps {
  project: Project;
  /** Markdown body pre-rendered by src/lib/markdown.ts (raw HTML escaped). */
  bodyHtml: string;
  /** View-transition names only make sense on the live detail page, where
   * they pair with the list cards. In the admin preview the id may be
   * blank or half-typed (an invalid/duplicate name aborts the whole
   * transition), so the preview opts out. */
  enableViewTransitions?: boolean;
}

export default function ProjectArticle({
  project: p,
  bodyHtml,
  enableViewTransitions = true,
}: ProjectArticleProps) {
  const vt = enableViewTransitions && p.id.length > 0;
  return (
    <article className="ref-project">
      <header className="ref-project__header">
        <p className="ref-project__category">{p.category}</p>
        <h1
          className="ref-project__title"
          style={vt ? { viewTransitionName: `ptitle-${p.id}` } : undefined}
        >
          {p.title}
        </h1>
        {p.tagline.length > 0 && <p className="ref-project__tagline">{p.tagline}</p>}
        <dl className="ref-project__spec">
          <div className="ref-project__spec-row">
            <dt className="ref-project__spec-label">Dates</dt>
            <dd className="ref-project__spec-value">{dateSpan(p.startDate, p.endDate)}</dd>
          </div>
          {p.role.length > 0 && (
            <div className="ref-project__spec-row">
              <dt className="ref-project__spec-label">Role</dt>
              <dd className="ref-project__spec-value">
                {p.role}
                {p.teamSize && p.teamSize > 1 ? ` · team of ${p.teamSize}` : ''}
              </dd>
            </div>
          )}
          <div className="ref-project__spec-row">
            <dt className="ref-project__spec-label">Status</dt>
            <dd className="ref-project__spec-value">{PROJECT_STATUS_LABEL[p.status]}</dd>
          </div>
          {p.stack.length > 0 && (
            <div className="ref-project__spec-row">
              <dt className="ref-project__spec-label">Stack</dt>
              <dd className="ref-project__spec-value">{p.stack.join(', ')}</dd>
            </div>
          )}
          {p.tags.length > 0 && (
            <div className="ref-project__spec-row">
              <dt className="ref-project__spec-label">Tags</dt>
              <dd className="ref-project__spec-value">{p.tags.join(', ')}</dd>
            </div>
          )}
        </dl>
      </header>

      {p.cover.length > 0 && (
        <figure className="ref-project__cover">
          <img
            src={withBase(p.cover)}
            {...({ srcset: responsiveSrcSet(p.cover), fetchpriority: 'high' } as ResponsiveImgAttrs)}
            sizes={COVER_SIZES}
            alt={`Cover image for ${p.title}`}
            width={1200}
            height={800}
            style={vt ? { viewTransitionName: `cover-${p.id}` } : undefined}
          />
        </figure>
      )}

      {p.highlights.length > 0 && (
        <section className="ref-project__section">
          <h2 className="ref-project__section-title">At a glance</h2>
          <ul className="ref-project__highlights">
            {p.highlights.map((h, i) => (
              <li key={`${i}-${h}`}>{h}</li>
            ))}
          </ul>
        </section>
      )}

      {bodyHtml.length > 0 && (
        <div className="ref-project__body" dangerouslySetInnerHTML={{ __html: bodyHtml }} />
      )}

      {p.metrics.length > 0 && (
        <section className="ref-project__section">
          <h2 className="ref-project__section-title">By the numbers</h2>
          <dl className="ref-project__metrics">
            {p.metrics.map((m, i) => (
              <div key={`${i}-${m.label}`} className="ref-project__metric">
                <dt className="ref-project__metric-label">{m.label}</dt>
                <dd className="ref-project__metric-value">{m.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {p.gallery.length > 0 && (
        <section className="ref-project__section">
          <h2 className="ref-project__section-title">Figures</h2>
          <div className="ref-project__gallery">
            {p.gallery.map((g, i) => (
              <figure key={`${i}-${g}`} className="ref-project__figure">
                <img
                  src={withBase(g)}
                  {...({ srcset: responsiveSrcSet(g) } as ResponsiveImgAttrs)}
                  sizes={GALLERY_SIZES}
                  // The cover is figure 1 only when one is rendered;
                  // a coverless project starts its gallery at figure 1.
                  alt={`${p.title} — figure ${i + (p.cover.length > 0 ? 2 : 1)}`}
                  width={1200}
                  height={800}
                  loading="lazy"
                  decoding="async"
                />
              </figure>
            ))}
          </div>
        </section>
      )}

      {p.models.length > 0 && (
        <section className="ref-project__section">
          <h2 className="ref-project__section-title">3D model</h2>
          {p.models.map((m, i) => (
            <div
              key={`${i}-${m.src}`}
              className="ref-project__media-host"
              data-model-host
              data-src={withBase(m.src)}
              data-poster={m.poster ? withBase(m.poster) : undefined}
              data-alt={m.label}
            >
              {m.poster && (
                <img
                  src={withBase(m.poster)}
                  {...({ srcset: responsiveSrcSet(m.poster) } as ResponsiveImgAttrs)}
                  sizes={COVER_SIZES}
                  alt=""
                  width={1200}
                  height={800}
                  loading="lazy"
                  decoding="async"
                  className="ref-project__media-poster"
                />
              )}
              <div className="ref-project__media-inner">
                <p className="ref-project__media-label">{m.label}</p>
                <button
                  type="button"
                  aria-label={`Power on 3D model: ${m.label}`}
                  data-load-model
                  className="ref-project__pill-button"
                >
                  Power it on
                </button>
                <p className="ref-project__media-note">
                  powers on when you tap · orbit with drag or arrow keys
                </p>
              </div>
            </div>
          ))}
        </section>
      )}

      {p.videos.length > 0 && (
        <section className="ref-project__section">
          <h2 className="ref-project__section-title">Video</h2>
          {p.videos.map((v, i) => (
            <div
              key={`${i}-${v.provider}-${v.id}`}
              className="ref-project__media-host"
              data-video-host
              data-provider={v.provider}
              data-vid={v.id}
              data-label={v.label}
            >
              <div className="ref-project__media-inner">
                <p className="ref-project__media-label">{v.label}</p>
                <button
                  type="button"
                  aria-label={`Play video: ${v.label}`}
                  data-load-video
                  className="ref-project__pill-button"
                >
                  Play video
                </button>
                <p className="ref-project__media-note">
                  plays from {v.provider === 'vimeo' ? 'Vimeo' : 'YouTube'} on tap
                </p>
              </div>
            </div>
          ))}
        </section>
      )}

      {p.confidential ? (
        <aside className="ref-project__nda">
          <p>Details under NDA</p>
          <p>
            Source, drawings and identifying material for this project are withheld under a
            confidentiality agreement. I'm happy to discuss the approach in conversation.
          </p>
        </aside>
      ) : (
        p.links.length > 0 && (
          <section className="ref-project__section">
            <h2 className="ref-project__section-title">Links</h2>
            <ul className="ref-project__links">
              {p.links.map((l, i) => (
                <li key={`${i}-${l.url}`}>
                  <a
                    href={withBase(l.url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ref-project__link-pill"
                    aria-label={`${LINK_KIND_LABEL[l.kind] ?? 'Link'}: ${l.label} (opens in a new tab)`}
                  >
                    {l.label} <span aria-hidden="true">↗</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )
      )}
    </article>
  );
}