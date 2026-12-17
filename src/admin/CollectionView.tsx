import { useEffect, useRef, useState } from 'react';
import type { CollectionSpec } from './schema';
import { useStore, GitHubError } from './store';
import type { Item } from './store';
import { useToast } from './Toast';
import { uniqueSlug } from './schema';

export default function CollectionView({
  spec,
  onBack,
  onEdit,
}: {
  spec: CollectionSpec;
  onBack: () => void;
  onEdit: (itemId: string | null) => void;
}) {
  const store = useStore();
  const { toast } = useToast();
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const loadInFlight = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Same load/retry shape as MediaLibrary and ProfileEditor: a failed
  // first load (flaky connection) offers Retry in place instead of
  // stranding the admin on an error banner whose only exit is back to
  // the dashboard and in again.
  async function load(isRetry = false) {
    if (loadInFlight.current) return;
    loadInFlight.current = true;
    setLoading(true);
    try {
      const s = await store.loadCollection(spec);
      setError(null);
      setItems(sortForList(spec, s.items));
      // The retry button unmounts with the error block; park focus on
      // the heading instead of dropping it to <body>.
      if (isRetry) headingRef.current?.focus();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load this collection.');
    } finally {
      loadInFlight.current = false;
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spec.name]);

  async function persist(next: Item[], message: string) {
    // Snapshot the list this change was derived from, so a 409 retry can
    // reapply just this change onto the newest version (like ItemEditor)
    // instead of force-saving the stale array over concurrent edits.
    const base = items ?? [];
    setBusy(true);
    try {
      await store.saveCollection(spec, next, message);
      setItems(sortForList(spec, next));
      toast({
        kind: 'ok',
        text: 'Saved. Your site updates in about a minute.',
        linkHref: store.client.actionsUrl(),
        linkLabel: 'Watch the update',
      });
    } catch (e) {
      if (e instanceof GitHubError && e.status === 409) {
        const retry = window.confirm(
          `${e.message}\n\nLoad the newest version and apply your change on top of it?`,
        );
        if (retry) {
          try {
            const fresh = await store.loadCollection(spec);
            const baseById = new Map(base.map((it) => [String(it['id']), it]));
            const nextById = new Map(next.map((it) => [String(it['id']), it]));
            // Keep fresh items this change never touched (including ones
            // added concurrently), drop ones it deleted, and for ones it
            // changed (toggle/reorder) overlay only the fields this
            // change actually altered onto the fresh item — taking the
            // whole stale item would revert concurrent edits to its
            // other fields (e.g. a title fixed in another tab while
            // this tab only toggled Published).
            const merged = fresh.items
              .filter((it) => !baseById.has(String(it['id'])) || nextById.has(String(it['id'])))
              .map((it) => {
                const changed = nextById.get(String(it['id']));
                const baseItem = baseById.get(String(it['id']));
                if (!changed || !baseItem || JSON.stringify(changed) === JSON.stringify(baseItem)) return it;
                const out: Item = { ...it };
                for (const k of new Set([...Object.keys(baseItem), ...Object.keys(changed)])) {
                  if (JSON.stringify(changed[k]) === JSON.stringify(baseItem[k])) continue;
                  if (k in changed) out[k] = changed[k];
                  else delete out[k];
                }
                return out;
              });
            // Insert items this change added (duplicate) at their position.
            next.forEach((it, idx) => {
              if (!baseById.has(String(it['id'])) && !merged.some((m) => String(m['id']) === String(it['id']))) {
                merged.splice(Math.min(idx, merged.length), 0, it);
              }
            });
            // Reapplied changes carry pre-conflict `order` values (and a
            // duplicated copy shares its source's), so merged items can
            // collide with concurrently added/reordered ones. Sort by
            // that intended order first, then renumber 1..N so no two
            // items share a sort key in the saved collection.
            const finalItems = spec.orderable
              ? sortForList(spec, merged).map((it, i) => ({ ...it, order: i + 1 }))
              : merged;
            await store.saveCollection(spec, finalItems, message);
            setItems(sortForList(spec, finalItems));
            toast({ kind: 'ok', text: 'Saved on top of the newer version. Your site updates in about a minute.' });
          } catch (e2) {
            // The change did not land, and the retry already
            // loaded the newest remote version into the store — resync
            // the list to it instead of leaving pre-conflict rows on
            // screen, whose next action would just conflict again.
            const fresh = await store.loadCollection(spec).catch(() => null);
            if (fresh) setItems(sortForList(spec, fresh.items));
            toast({
              kind: 'error',
              text:
                (e2 instanceof Error ? e2.message : 'Save failed.') +
                (fresh
                  ? ''
                  : ' Refreshing the latest list also failed, so the rows below may be out of date — reload before trying again.'),
            });
          }
        } else {
          // Declining the overwrite leaves the same stale list behind:
          // show the newest remote version so the next action starts
          // from truth instead of conflicting again.
          const fresh = await store.loadCollection(spec).catch(() => null);
          if (fresh) {
            setItems(sortForList(spec, fresh.items));
            // The list just changed under the owner (their reorder /
            // toggle / delete / duplicate reverted to the remote
            // version); say so, like every other persist outcome,
            // instead of leaving them to guess whether it applied.
            toast({
              kind: 'error',
              text: 'Your change was not applied. Showing the latest version from GitHub.',
            });
          } else
            toast({
              kind: 'error',
              text: 'Your change was not applied, and refreshing the latest list failed, so the rows below may be out of date — reload before trying again.',
            });
        }
      } else {
        toast({ kind: 'error', text: e instanceof Error ? e.message : 'Save failed.' });
      }
    } finally {
      setBusy(false);
    }
  }

  function move(idx: number, dir: -1 | 1) {
    if (!items) return;
    const next = [...items];
    const j = idx + dir;
    if (j < 0 || j >= next.length) return;
    const a = next[idx]!;
    next[idx] = next[j]!;
    next[j] = a;
    // renumber the manual order field without mutating the loaded items
    const renumbered = next.map((it, i) => ({ ...it, order: i + 1 }));
    void persist(renumbered, `Reorder ${spec.label.toLowerCase()}`);
  }

  function togglePublished(idx: number) {
    if (!items) return;
    const next = items.map((it, i) =>
      i === idx ? { ...it, published: !(it['published'] as boolean) } : it,
    );
    const it = next[idx]!;
    void persist(
      next,
      `${it['published'] ? 'Publish' : 'Unpublish'} ${spec.itemNoun}: ${String(it[spec.titleKey] ?? it['id'])}`,
    );
  }

  function duplicate(idx: number) {
    if (!items) return;
    const src = items[idx]!;
    const taken = new Set(items.map((i) => String(i['id'])));
    const copy: Item = JSON.parse(JSON.stringify(src)) as Item;
    copy['id'] = uniqueSlug(`${String(src['id'])}-copy`, taken);
    copy[spec.titleKey] = `${String(src[spec.titleKey] ?? '')} (copy)`;
    if (spec.publishable) copy['published'] = false;
    delete copy['sample'];
    const next = [...items.slice(0, idx + 1), copy, ...items.slice(idx + 1)];
    // The copy inherits the source's `order`, so an orderable collection
    // would save two items sharing one sort key (the 409-retry path in
    // persist already renumbers for exactly this collision). Renumber
    // 1..N like move() so the copy keeps its slot after the source.
    const ordered = spec.orderable ? next.map((it, i) => ({ ...it, order: i + 1 })) : next;
    void persist(ordered, `Add ${spec.itemNoun}: ${String(copy[spec.titleKey])}`);
  }

  function remove(idx: number) {
    if (!items) return;
    const it = items[idx]!;
    if (
      !window.confirm(
        `Delete "${String(it[spec.titleKey] ?? it['id'])}"? It disappears from the site on the next update. This cannot be undone from here.`,
      )
    )
      return;
    const next = items.filter((_, i) => i !== idx);
    void persist(next, `Delete ${spec.itemNoun}: ${String(it[spec.titleKey] ?? it['id'])}`);
  }

  return (
    <div>
      {/* Navigation stays locked while a list save is in flight, like the
          row actions below: opening the editor mid-save loads the pre-save
          collection from GitHub, and saving from there would silently
          revert the toggle/reorder (or resurrect a just-deleted item). */}
      <button
        type="button"
        onClick={onBack}
        disabled={busy}
        className="mono text-[0.8rem] text-muted hover:text-text min-h-[44px] disabled:opacity-40 transition-colors"
      >
        <span aria-hidden="true">←</span> Dashboard
      </button>
      <div className="flex flex-wrap items-center justify-between gap-4 mt-2">
        <h1 ref={headingRef} tabIndex={-1} className="h2">{spec.label}</h1>
        <button
          type="button"
          onClick={() => onEdit(null)}
          disabled={busy}
          className="mono text-[0.8rem] bg-accent text-accent-ink rounded px-4 py-2.5 min-h-[44px] disabled:opacity-40 hover:opacity-90 transition-opacity"
        >
          Add {spec.itemNoun}
        </button>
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

      {items === null && !error && (
        <p className="mono text-[0.8rem] text-muted mt-8">Loading from GitHub…</p>
      )}

      {items !== null && items.length === 0 && (
        <div className="border border-dashed border-line rounded p-10 text-center mt-8">
          <p className="text-muted">
            Nothing here yet. “Add {spec.itemNoun}” starts the first one.
          </p>
        </div>
      )}

      {items !== null && items.length > 0 && (
        <ol className="mt-8 space-y-3">
          {items.map((it, idx) => {
            const title = String(it[spec.titleKey] ?? it['id'] ?? '');
            // Row actions repeat on every item, so their accessible names
            // must carry the item (like Move up/down already did) — a
            // screen-reader button list of bare "Edit"/"Delete" entries
            // cannot tell which item each acts on.
            const label = title.trim() || 'untitled item';
            const subtitle = spec.subtitleKey ? String(it[spec.subtitleKey] ?? '') : '';
            const draft = spec.publishable && it['published'] === false;
            const sample = it['sample'] === true;
            return (
              <li
                key={String(it['id'] ?? idx)}
                className="border hairline rounded bg-panel p-4 flex flex-wrap items-center gap-3"
              >
                {spec.orderable && (
                  <div className="flex flex-col gap-1">
                    <button
                      type="button"
                      aria-label={`Move ${label} up`}
                      onClick={() => move(idx, -1)}
                      disabled={busy || idx === 0}
                      className="mono text-muted hover:text-text border hairline rounded w-9 h-9 disabled:opacity-30 transition-colors"
                    >
                      <span aria-hidden="true">↑</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${label} down`}
                      onClick={() => move(idx, 1)}
                      disabled={busy || idx === items.length - 1}
                      className="mono text-muted hover:text-text border hairline rounded w-9 h-9 disabled:opacity-30 transition-colors"
                    >
                      <span aria-hidden="true">↓</span>
                    </button>
                  </div>
                )}
                <div className="flex-1 min-w-[10rem]">
                  <p className="font-semibold leading-snug">{title}</p>
                  <p className="mono text-[0.72rem] text-muted mt-1">
                    {[subtitle || null, draft ? 'DRAFT' : null, sample ? 'SAMPLE — replace with your own' : null]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {spec.publishable && (
                    <button
                      type="button"
                      aria-label={`${draft ? 'Publish' : 'Unpublish'} ${label}`}
                      onClick={() => togglePublished(idx)}
                      disabled={busy}
                      className={`mono text-[0.72rem] border rounded px-3 py-2.5 min-h-[44px] transition-colors ${
                        draft
                          ? 'border-line-strong text-muted hover:text-text'
                          : 'border-accent text-accent-text'
                      }`}
                    >
                      {draft ? 'Draft' : 'Published'}
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={`Edit ${label}`}
                    onClick={() => onEdit(String(it['id']))}
                    disabled={busy}
                    className="mono text-[0.72rem] bg-accent text-accent-ink rounded px-3 py-2.5 min-h-[44px] disabled:opacity-40 hover:opacity-90 transition-opacity"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    aria-label={`Duplicate ${label}`}
                    onClick={() => duplicate(idx)}
                    disabled={busy}
                    className="mono text-[0.72rem] border border-line-strong text-muted hover:text-text rounded px-3 py-2.5 min-h-[44px] transition-colors"
                  >
                    Duplicate
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${label}`}
                    onClick={() => remove(idx)}
                    disabled={busy}
                    className="mono text-[0.72rem] border border-line-strong text-muted hover:text-accent-text hover:border-accent rounded px-3 py-2.5 min-h-[44px] transition-colors"
                  >
                    Delete
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

/** Presentation order: manual `order` where the collection has it, else date.
    Projects break order ties by start date, newest first. */
function sortForList(spec: CollectionSpec, items: Item[]): Item[] {
  const copy = [...items];
  if (spec.orderable) {
    const tieByStartDate = spec.fields.some((f) => f.key === 'startDate');
    copy.sort((a, b) => {
      const byOrder = Number(a['order'] ?? 0) - Number(b['order'] ?? 0);
      if (byOrder !== 0 || !tieByStartDate) return byOrder;
      return String(b['startDate'] ?? '').localeCompare(String(a['startDate'] ?? ''));
    });
  } else if (copy.some((i) => typeof i['startDate'] === 'string')) {
    copy.sort((a, b) => String(b['startDate'] ?? '').localeCompare(String(a['startDate'] ?? '')));
  } else if (copy.some((i) => typeof i['issueDate'] === 'string')) {
    copy.sort((a, b) => String(b['issueDate'] ?? '').localeCompare(String(a['issueDate'] ?? '')));
  }
  return copy;
}
