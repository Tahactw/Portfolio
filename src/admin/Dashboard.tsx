import { useEffect, useState } from 'react';
import { collections } from './schema';
import type { CollectionSpec } from './schema';
import { useStore } from './store';
import { useToast } from './Toast';

interface Row {
  spec: CollectionSpec;
  count: number | null;
  drafts: number;
  samples: number;
  lastEdited: string | null;
  loadFailed: boolean;
}

export default function Dashboard({
  onOpenCollection,
  onOpenProfile,
  onOpenMedia,
}: {
  onOpenCollection: (spec: CollectionSpec) => void;
  onOpenProfile: () => void;
  onOpenMedia: () => void;
}) {
  const store = useStore();
  const { toast } = useToast();
  const [rows, setRows] = useState<Row[]>(
    collections.map((spec) => ({
      spec,
      count: null,
      drafts: 0,
      samples: 0,
      lastEdited: null,
      loadFailed: false,
    })),
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [removingSamples, setRemovingSamples] = useState(false);
  // True until the initial per-collection load finishes. The sample
  // banner appears as soon as the first loaded collection reports
  // samples, but removeAllSamples only cleans rows already counted —
  // clicking mid-load would skip collections not yet loaded and still
  // toast "All sample content removed". Gate the button on this.
  const [loadingCollections, setLoadingCollections] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const spec of collections) {
        try {
          const state = await store.loadCollection(spec);
          const date = await store.client.lastCommitDate(spec.file);
          if (cancelled) return;
          setRows((rs) =>
            rs.map((r) =>
              r.spec.name === spec.name
                ? {
                    ...r,
                    count: state.items.length,
                    drafts: state.items.filter((i) => i['published'] === false).length,
                    samples: state.items.filter((i) => i['sample'] === true).length,
                    lastEdited: date,
                  }
                : r,
            ),
          );
        } catch (e) {
          if (cancelled) return;
          // One unreadable collection must not strand the rest: returning
          // here left every later card claiming "Loading from GitHub…"
          // forever. Mark this row failed, keep the first error for the
          // banner, and carry on loading the remaining collections.
          // Opening the failed card retries its load in CollectionView.
          setLoadError(
            (prev) =>
              prev ?? (e instanceof Error ? e.message : 'Could not load content from GitHub.'),
          );
          setRows((rs) =>
            rs.map((r) => (r.spec.name === spec.name ? { ...r, loadFailed: true } : r)),
          );
        }
      }
      if (!cancelled) setLoadingCollections(false);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const totalSamples = rows.reduce((n, r) => n + r.samples, 0);

  async function removeAllSamples() {
    if (loadingCollections) return;
    if (
      !window.confirm(
        'Remove every sample item from all collections? Your own items are kept. This cannot be undone from here.',
      )
    )
      return;
    setRemovingSamples(true);
    // Collections are saved one at a time, so a failure part-way leaves the
    // earlier ones already cleaned on GitHub. Reflect each save in the rows
    // as it lands; updating only after the whole loop left the banner and
    // counts claiming samples that were already gone, and a retry would
    // re-save those collections for nothing.
    let cleaned = 0;
    const failed: string[] = [];
    let firstDetail = '';
    try {
      for (const row of rows) {
        // Isolate each collection: one unreadable collection (corrupt
        // JSON, a failed load already flagged on its card) used to abort
        // the whole batch, so sample items in every later collection
        // stayed put even though they were perfectly removable.
        try {
          // Decide from the freshly loaded collection, not the row snapshot:
          // skipping rows that showed 0 samples at dashboard load missed
          // samples added since (another tab), yet the success toast still
          // claimed all samples were gone. Loading every collection also
          // avoids a needless save when its samples were already removed.
          const state = await store.loadCollection(row.spec);
          const kept = state.items.filter((i) => i['sample'] !== true);
          if (kept.length !== state.items.length) {
            await store.saveCollection(row.spec, kept, `Remove sample ${row.spec.label.toLowerCase()}`);
            cleaned += 1;
          }
          // Counts come from the freshly loaded `kept`, not the row closure:
          // subtracting row.samples from the count captured at dashboard load
          // drifts if items were added/removed since (another tab, an edit
          // before returning here). Sample items can also be unpublished
          // drafts (the sample projects are), so drafts recount from kept too.
          setRows((rs) =>
            rs.map((r) =>
              r.spec.name === row.spec.name
                ? {
                    ...r,
                    count: kept.length,
                    drafts: kept.filter((i) => i['published'] === false).length,
                    samples: 0,
                  }
                : r,
            ),
          );
        } catch (e) {
          failed.push(row.spec.label);
          if (!firstDetail)
            firstDetail = e instanceof Error ? e.message : 'Removing samples failed.';
        }
      }
      if (failed.length > 0) {
        toast({
          kind: 'error',
          text: `${firstDetail} Could not clean ${failed.join(', ')} — the other collections were still processed and the counts above show what is left.`,
        });
        return;
      }
      toast({
        kind: 'ok',
        text: 'All sample content removed. Your site updates in about a minute.',
        linkHref: store.client.actionsUrl(),
        linkLabel: 'Watch the update',
      });
    } catch (e) {
      const detail = e instanceof Error ? e.message : 'Removing samples failed.';
      toast({
        kind: 'error',
        text:
          cleaned > 0
            ? `${detail} ${cleaned} collection${cleaned === 1 ? ' was' : 's were'} already cleaned — the counts above show what is left.`
            : detail,
      });
    } finally {
      setRemovingSamples(false);
    }
  }

  return (
    <div>
      <p className="eyebrow">Dashboard</p>
      <h1 className="h2 mt-2">Your content</h1>

      {loadError && (
        <div role="alert" className="border border-accent rounded p-4 mt-6 text-[0.9rem]">
          {loadError}
        </div>
      )}

      {totalSamples > 0 && (
        <div className="border border-accent rounded p-4 sm:p-5 mt-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[0.95rem] font-semibold">
              Your content still contains {loadingCollections ? 'at least ' : ''}
              {totalSamples} sample item{totalSamples === 1 ? '' : 's'}.
            </p>
            <p className="text-muted text-[0.85rem] mt-1">
              Sample items are hidden from the public site. Replace them with your own work
              (editing an item makes it yours), or remove them here in one go.
            </p>
          </div>
          <button
            type="button"
            onClick={removeAllSamples}
            disabled={removingSamples || loadingCollections}
            className="mono text-[0.8rem] border border-accent text-accent-text rounded px-4 py-2.5 min-h-[44px] hover:bg-accent hover:text-accent-ink transition-colors disabled:opacity-60"
          >
            {removingSamples
              ? 'Removing…'
              : loadingCollections
                ? 'Loading content…'
                : 'Remove all samples'}
          </button>
        </div>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-8">
        {rows.map((r) => (
          <button
            key={r.spec.name}
            type="button"
            onClick={() => onOpenCollection(r.spec)}
            className="text-left border hairline rounded bg-panel p-5 hover:border-line-strong transition-colors min-h-[44px]"
          >
            <span className="flex items-baseline justify-between gap-3">
              <span className="font-semibold">{r.spec.label}</span>
              <span className="mono-nums text-[1.3rem] text-accent-text">
                {r.count === null ? (r.loadFailed ? '—' : '…') : r.count}
              </span>
            </span>
            <span className="block mono text-[0.72rem] text-muted mt-2">
              {r.count === null
                ? r.loadFailed
                  ? 'Could not load — open to retry'
                  : 'Loading from GitHub…'
                : [
                    r.drafts > 0 ? `${r.drafts} draft${r.drafts === 1 ? '' : 's'}` : null,
                    r.samples > 0 ? `${r.samples} sample${r.samples === 1 ? '' : 's'}` : null,
                    r.lastEdited
                      ? `edited ${new Date(r.lastEdited).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'up to date'}
            </span>
          </button>
        ))}

        <button
          type="button"
          onClick={onOpenProfile}
          className="text-left border hairline rounded bg-panel p-5 hover:border-line-strong transition-colors min-h-[44px]"
        >
          <span className="block font-semibold">Profile & site settings</span>
          <span className="block mono text-[0.72rem] text-muted mt-2">
            Name, bio, photo, résumé, email, categories, contact form
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenMedia}
          className="text-left border hairline rounded bg-panel p-5 hover:border-line-strong transition-colors min-h-[44px]"
        >
          <span className="block font-semibold">Media library</span>
          <span className="block mono text-[0.72rem] text-muted mt-2">
            Every uploaded image, model and document — reuse or clean up
          </span>
        </button>
      </div>

      <p className="mono text-[0.72rem] text-muted mt-10 leading-relaxed max-w-xl">
        Saves commit to GitHub and the public site rebuilds itself — changes appear in about a
        minute. Drafts (unpublished items) never appear on the public site.
      </p>
    </div>
  );
}
