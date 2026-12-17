/**
 * The media library: everything under public/media/, with usage detection
 * across all content files so orphans are visible and safe to delete.
 */
import { useEffect, useRef, useState } from 'react';
import { collections } from './schema';
import { useStore } from './store';
import { useToast } from './Toast';
import { formatBytes } from './image';
import { onTabListKeyDown } from './tablist';
import { stripBase } from '../lib/paths';
import type { TreeEntry } from './github';

interface MediaRow extends TreeEntry {
  sitePath: string;
  usedBy: string[];
}

export default function MediaLibrary({ onBack }: { onBack: () => void }) {
  const store = useStore();
  const { toast } = useToast();
  const [rows, setRows] = useState<MediaRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'unused'>('all');
  // A set, not a single path: deleting a second file while the first is
  // in flight overwrote the lone busy path (re-enabling the first row's
  // Delete), and the first delete's finally then cleared it outright,
  // re-enabling the second row mid-delete — duplicate delete requests.
  const [busyPaths, setBusyPaths] = useState<ReadonlySet<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const loadInFlight = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  async function load(isRetry = false) {
    if (loadInFlight.current) return;
    loadInFlight.current = true;
    setLoading(true);
    try {
      const entries = await store.client.listTree('public/media/');
      // gather every media reference in every content file
      const referenced = new Map<string, string[]>();
      // A reference may carry a ?query/#hash suffix or differ in case from
      // the file on disk; keying on the raw string would mark a live asset
      // "not used anywhere" and offer to delete it. Compare normalized.
      const normalizeMediaKey = (p: string) => (p.split(/[?#]/)[0] ?? p).toLowerCase();
      const note = (path: string, source: string) => {
        const key = normalizeMediaKey(path);
        const list = referenced.get(key) ?? [];
        if (!list.includes(source)) list.push(source);
        referenced.set(key, list);
        // A hand-committed file whose name needs URL-encoding (a space,
        // say) is referenced percent-encoded — markdown cannot carry a
        // literal space — while the tree entry carries the raw name, so
        // keying only on the encoded string marks the live asset unused
        // and offers Delete. Note the decoded form too. (Decoding the
        // entry side instead would break a file literally named with
        // "%20", whose reference is "%2520"; noting both reference forms
        // can only over-report "used", which is harmless here.)
        try {
          const decoded = decodeURIComponent(path.split(/[?#]/)[0] ?? path).toLowerCase();
          if (decoded !== key) {
            const dlist = referenced.get(decoded) ?? [];
            if (!dlist.includes(source)) dlist.push(source);
            referenced.set(decoded, dlist);
          }
        } catch {
          /* malformed %-escape: the raw key above still stands */
        }
      };
      // Filenames may contain parentheses (part_(rev1).png, committed by
      // hand or typed into markdown), so the pattern must not stop at the
      // first ')': that truncated the reference, the live asset read "not
      // used anywhere", and Delete was offered for it. The match instead
      // runs to whitespace/quote/angle bracket and may swallow the
      // markdown closer or sentence punctuation after the path, so note
      // the raw match AND every trailing-punctuation trim of it — a false
      // "used" is harmless, a false "unused" here is deletable.
      const mediaPathPattern = /\/media\/[^\s"'<>]+/gi;
      const scan = (v: unknown, source: string) => {
        if (typeof v === 'string') {
          // A direct media field holds exactly the path, spaces and all
          // (a hand-committed "my file.png" renders fine through
          // withBase); the whitespace-stopping pattern below truncated
          // it to "/media/my", so the live file read unused. Note the
          // whole value too — if it is really prose starting with a
          // path, the extra key simply never matches a file.
          // A base-prefixed direct value ("/Portfolio/media/my
          // file.png") renders fine through withBase, so it must count
          // as a reference too: keying the whole value only for the
          // "/media/" form left the whitespace pattern to truncate it
          // to "/media/my" and the live file read unused. stripBase
          // normalizes both forms (and the unslashed/lowercase base).
          const stripped = stripBase(v.trim());
          if (stripped.startsWith('/media/')) note(stripped, source);
          // Markdown fields embed paths (![alt](/media/...)) inside a
          // longer string; without this those images look unused and
          // deletable here while a case study still shows them. The
          // angle-bracket destination (![alt](</media/my file.png>)) is
          // the one markdown form that may carry literal spaces, and
          // marked renders it — capture inside the brackets whole
          // before the whitespace-stopping pattern truncates it. The
          // base-prefixed angle form needs the same capture.
          for (const match of v.matchAll(/<([^<>]*\/media\/[^<>]+)>/gi)) {
            if (match[1]) note(stripBase(match[1]), source);
          }
          for (const match of v.matchAll(mediaPathPattern)) {
            let candidate = match[0];
            note(candidate, source);
            while (/[).,;:!?\]]$/.test(candidate)) {
              candidate = candidate.slice(0, -1);
              note(candidate, source);
            }
          }
        } else if (Array.isArray(v)) {
          for (const x of v) scan(x, source);
        } else if (v && typeof v === 'object') {
          for (const x of Object.values(v as Record<string, unknown>)) scan(x, source);
        }
      };
      for (const spec of collections) {
        const state = await store.loadCollection(spec);
        for (const item of state.items) scan(item, spec.label);
      }
      const prof = await store.loadProfile();
      scan(prof.data, 'Profile');

      setError(null);
      setRows(
        entries.map((e) => ({
          ...e,
          sitePath: e.path.replace(/^public/, ''),
          usedBy: referenced.get(normalizeMediaKey(e.path.replace(/^public/, ''))) ?? [],
        })),
      );
      // The retry button unmounts with the error block; park focus on the
      // heading instead of dropping it to <body>.
      if (isRetry) headingRef.current?.focus();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the media library.');
    } finally {
      loadInFlight.current = false;
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function remove(row: MediaRow) {
    if (row.usedBy.length > 0) return;
    if (
      !window.confirm(
        `Delete ${row.path.split('/').pop()}? Nothing on the site uses it, so this is safe — but it cannot be undone from here.`,
      )
    )
      return;
    setBusyPaths((prev) => new Set(prev).add(row.path));
    try {
      await store.deleteMedia(row.path, row.sha);
      setRows((rs) => (rs ? rs.filter((r) => r.path !== row.path) : rs));
      toast({ kind: 'ok', text: 'File deleted.' });
    } catch (e) {
      toast({ kind: 'error', text: e instanceof Error ? e.message : 'Delete failed.' });
    } finally {
      setBusyPaths((prev) => {
        const next = new Set(prev);
        next.delete(row.path);
        return next;
      });
    }
  }

  const shown = rows?.filter((r) => (filter === 'unused' ? r.usedBy.length === 0 : true)) ?? null;
  const unusedCount = rows?.filter((r) => r.usedBy.length === 0).length ?? 0;

  return (
    <div>
      <button
        type="button"
        onClick={onBack}
        className="mono text-[0.8rem] text-muted hover:text-text min-h-[44px] transition-colors"
      >
        <span aria-hidden="true">←</span> Dashboard
      </button>
      <div className="flex flex-wrap items-center justify-between gap-4 mt-2">
        <h1 className="h2" ref={headingRef} tabIndex={-1}>Media library</h1>
        <div className="flex gap-1" role="tablist" aria-label="Filter" onKeyDown={onTabListKeyDown}>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'all'}
            tabIndex={filter === 'all' ? 0 : -1}
            onClick={() => setFilter('all')}
            className={`mono text-[0.8rem] px-3 py-2.5 min-h-[44px] transition-colors ${filter === 'all' ? 'text-accent-text' : 'text-muted hover:text-text'}`}
          >
            All {rows ? `(${rows.length})` : ''}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === 'unused'}
            tabIndex={filter === 'unused' ? 0 : -1}
            onClick={() => setFilter('unused')}
            className={`mono text-[0.8rem] px-3 py-2.5 min-h-[44px] transition-colors ${filter === 'unused' ? 'text-accent-text' : 'text-muted hover:text-text'}`}
          >
            Unused {rows ? `(${unusedCount})` : ''}
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="border border-accent rounded p-4 mt-6 text-[0.9rem]">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={loading}
            aria-busy={loading || undefined}
            className="mono text-[0.8rem] border border-line-strong rounded px-3 py-2 min-h-[44px] mt-3 hover:border-accent hover:text-accent-text transition-colors disabled:opacity-50"
          >
            {loading ? 'Retrying…' : 'Retry'}
          </button>
        </div>
      )}
      {shown === null && !error && (
        <p className="mono text-[0.8rem] text-muted mt-8">Reading the repository…</p>
      )}
      {shown !== null && shown.length === 0 && (
        <div className="border border-dashed border-line rounded p-10 text-center mt-8">
          <p className="text-muted">
            {filter === 'unused'
              ? 'No orphaned files — everything uploaded is in use somewhere.'
              : 'No media yet. Files appear here as you add them to projects and certificates.'}
          </p>
        </div>
      )}

      {shown !== null && shown.length > 0 && (
        <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 mt-8">
          {shown.map((row) => {
            const isImage = /\.(webp|jpe?g|png|gif|avif)$/i.test(row.path);
            return (
              <li key={row.path} className="border hairline rounded overflow-hidden bg-panel">
                {isImage ? (
                  <img
                    src={store.client.rawUrl(row.path)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="w-full h-28 object-cover border-b hairline"
                  />
                ) : (
                  <div className="h-28 flex items-center justify-center mono text-[0.75rem] text-muted border-b hairline">
                    {row.path.split('.').pop()?.toUpperCase()}
                  </div>
                )}
                <div className="p-3">
                  <p className="mono text-[0.65rem] break-all">{row.path.split('/').pop()}</p>
                  <p className="mono text-[0.65rem] text-muted mt-1">
                    {formatBytes(row.size)} ·{' '}
                    {row.usedBy.length > 0 ? `used in ${row.usedBy.join(', ')}` : 'not used anywhere'}
                  </p>
                  {row.usedBy.length === 0 && (
                    <button
                      type="button"
                      onClick={() => void remove(row)}
                      disabled={busyPaths.has(row.path)}
                      className="mono text-[0.7rem] border border-line-strong text-muted hover:text-accent-text hover:border-accent rounded px-2.5 py-2 min-h-[36px] mt-2 transition-colors disabled:opacity-50"
                    >
                      {busyPaths.has(row.path) ? 'Deleting…' : 'Delete'}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
