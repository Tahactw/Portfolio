import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CollectionSpec, FieldSpec, MediaKind } from './schema';
import { slugify, uniqueSlug, validateItem } from './schema';
import { useStore, GitHubError } from './store';
import type { Item } from './store';
import { useToast } from './Toast';
import { Field } from './fields';
import MediaPicker from './MediaPicker';
import Preview from './Preview';
import { onTabListKeyDown } from './tablist';

interface PickerState {
  kind: MediaKind;
  dir: string;
  onPick: (path: string) => void;
}

const DRAFT_PREFIX = 'portfolio-admin-draft:';

export default function ItemEditor({
  spec,
  itemId,
  onDone,
  onUnsavedChange,
}: {
  spec: CollectionSpec;
  itemId: string | null;
  onDone: () => void;
  onUnsavedChange?: (unsaved: boolean) => void;
}) {
  const store = useStore();
  const { toast } = useToast();
  const [items, setItems] = useState<Item[] | null>(null);
  const [value, setValue] = useState<Item | null>(null);
  const [baseline, setBaseline] = useState<string>('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [tab, setTab] = useState<'edit' | 'preview'>('edit');
  const [picker, setPicker] = useState<PickerState | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draftOffer, setDraftOffer] = useState<Item | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const slugTouched = useRef(false);
  const savingRef = useRef(false);
  const draftKey = `${DRAFT_PREFIX}${spec.name}:${itemId ?? 'new'}`;

  /* ------------------------------------------------------------- load */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const state = await store.loadCollection(spec);
        if (cancelled) return;
        setItems(state.items);
        const base = itemId
          ? (state.items.find((i) => String(i['id']) === itemId) ?? null)
          : (spec.newItem() as Item);
        if (itemId && !base) {
          setLoadError(`No ${spec.itemNoun} with the id "${itemId}" exists any more.`);
          return;
        }
        setValue(base);
        setBaseline(JSON.stringify(base));
        if (itemId) slugTouched.current = true;
        // profile categories feed the category dropdown
        if (spec.fields.some((f) => f.key === 'category')) {
          const prof = store.profile ?? (await store.loadProfile());
          if (!cancelled) setCategories((prof.data['categories'] as string[]) ?? []);
        }
        // offer an unsaved draft if one exists and differs
        try {
          const raw = localStorage.getItem(draftKey);
          if (raw) {
            const parsed = JSON.parse(raw) as { value: Item };
            if (JSON.stringify(parsed.value) !== JSON.stringify(base)) {
              setDraftOffer(parsed.value);
            } else {
              localStorage.removeItem(draftKey);
            }
          }
        } catch {
          /* corrupt draft: ignore */
        }
      } catch (e) {
        if (!cancelled)
          setLoadError(e instanceof Error ? e.message : 'Could not load from GitHub.');
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spec.name, itemId]);

  /* -------------------------------------------------- autosave drafts */
  useEffect(() => {
    // While an earlier draft is on offer, autosave must not overwrite it
    // in storage before the owner chooses Restore or Discard — typing
    // first would otherwise destroy the stored draft silently. Once the
    // offer is resolved this effect re-runs and saves current edits.
    if (!value || draftOffer) return;
    if (JSON.stringify(value) === baseline) {
      // Edited back to the saved version: the autosaved draft no longer
      // describes unsaved work, so drop it instead of re-offering those
      // reverted edits as an earlier session's draft on the next open.
      try {
        localStorage.removeItem(draftKey);
      } catch {
        /* ignore */
      }
      return;
    }
    try {
      localStorage.setItem(draftKey, JSON.stringify({ value, at: Date.now() }));
    } catch {
      /* storage full/unavailable — autosave silently off */
    }
  }, [value, baseline, draftKey, draftOffer]);

  // While an earlier draft is on offer, autosave is paused (above), so
  // edits made now exist only in memory. Report that so header
  // navigation can warn instead of silently discarding them.
  const unsavedNotDrafted =
    !!draftOffer && !!value && JSON.stringify(value) !== baseline;
  useEffect(() => {
    onUnsavedChange?.(unsavedNotDrafted);
  }, [unsavedNotDrafted, onUnsavedChange]);
  useEffect(() => () => onUnsavedChange?.(false), [onUnsavedChange]);

  /* ------------------------------------------------------ field logic */
  const currentCategory =
    typeof value?.['category'] === 'string' ? String(value?.['category']) : '';

  const specWithOptions = useMemo(() => {
    const categoryOptions = categories.map((c) => ({ value: c, label: c }));
    if (currentCategory && !categories.includes(currentCategory)) {
      categoryOptions.push({
        value: currentCategory,
        label: `${currentCategory} (removed from profile categories)`,
      });
    }
    return {
      ...spec,
      fields: spec.fields.map((f) =>
        f.key === 'category' ? { ...f, options: categoryOptions } : f,
      ),
    };
  }, [spec, categories, currentCategory]);

  const suggestions = useMemo(() => {
    const pools: Record<string, string[]> = {};
    if (!items) return pools;
    for (const f of spec.fields) {
      if (!f.suggestFrom) continue;
      const seen = new Set<string>();
      for (const it of items) {
        const v = it[f.suggestFrom];
        if (Array.isArray(v)) for (const s of v) typeof s === 'string' && seen.add(s);
        else if (typeof v === 'string' && v) seen.add(v);
      }
      pools[f.key] = [...seen].sort();
    }
    return pools;
  }, [items, spec.fields]);

  const setField = useCallback(
    (key: string, v: unknown) => {
      // Editing a field retires its stale save-time error immediately;
      // full validation still runs on the next save. The auto-slug
      // follows the title, so a title edit also retires the slug error.
      setErrors((cur) => {
        const keys = key === spec.titleKey && !slugTouched.current ? [key, 'id'] : [key];
        if (!keys.some((k) => cur[k])) return cur;
        const next = { ...cur };
        for (const k of keys) delete next[k];
        return next;
      });
      setValue((cur) => {
        if (!cur) return cur;
        const next = { ...cur, [key]: v };
        // keep the slug tracking the title until the owner edits the slug
        if (key === spec.titleKey && !slugTouched.current) {
          next['id'] = slugify(String(v ?? ''));
        }
        return next;
      });
    },
    [spec.titleKey],
  );

  const openPicker = useCallback<(kind: MediaKind, dir: string, onPick: (p: string) => void) => void>(
    (kind, dir, onPick) => setPicker({ kind, dir, onPick }),
    [],
  );

  /* -------------------------------------------------------------- save */
  async function save() {
    if (!value || !items || savingRef.current) return;
    const otherIds = new Set(
      items.filter((i) => String(i['id']) !== itemId).map((i) => String(i['id'])),
    );
    // Auto-resolve the slug before validating when it is empty or still
    // auto-derived from the title on a new item: typing a title that
    // slugifies to an existing item's id fills candidate.id eagerly
    // (setField), so uniquing only an empty slug left that collision to
    // fail validation instead of resolving to the -2 form. A slug the
    // owner typed (or restored from a draft) is theirs — leave it for
    // validation to flag if it collides.
    let candidate = value;
    if (!candidate['id'] || (!itemId && !slugTouched.current)) {
      const base = candidate['id']
        ? String(candidate['id'])
        : slugify(String(candidate[spec.titleKey] ?? ''));
      candidate = { ...candidate, id: uniqueSlug(base, otherIds) };
    }
    const errs = validateItem(specWithOptions, candidate, otherIds);
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      setTab('edit');
      toast({ kind: 'error', text: 'Not saved yet — a few fields need attention. They are marked below.' });
      // move focus to the error summary for keyboard/screen-reader users;
      // it mounts with this state update, so focus after the render
      requestAnimationFrame(() => document.getElementById('editor-errors')?.focus());
      return;
    }

    const title = String(candidate[spec.titleKey] ?? candidate['id']);
    // editing strips the sample flag: it is your item now
    candidate = { ...candidate };
    delete candidate['sample'];
    let nextItems: Item[];
    if (itemId) {
      nextItems = items.map((i) => (String(i['id']) === itemId ? candidate : i));
    } else {
      if (spec.orderable) {
        const maxOrder = Math.max(0, ...items.map((i) => Number(i['order'] ?? 0)));
        candidate = { ...candidate, order: maxOrder + 1 };
      }
      nextItems = [...items, candidate];
    }
    const message = `${itemId ? 'Update' : 'Add'} ${spec.itemNoun}: ${title}`;

    savingRef.current = true;
    setSaving(true);
    try {
      await store.saveCollection(spec, nextItems, message);
      afterSave();
    } catch (e) {
      if (e instanceof GitHubError && e.status === 409) {
        const retry = window.confirm(
          `${e.message}\n\nLoad the newest version and apply your change on top of it?`,
        );
        if (retry) {
          try {
            const fresh = await store.loadCollection(spec);
            let retryCandidate = candidate;
            // A new item's slug was checked against the pre-save
            // snapshot only; if a concurrent add claimed the same slug
            // (one way this 409 arose), re-unique it against the fresh
            // collection — the append below filters by id, so keeping
            // the colliding slug would silently delete that other item.
            if (
              !itemId &&
              fresh.items.some((i) => String(i['id']) === String(candidate['id']))
            ) {
              retryCandidate = {
                ...candidate,
                id: uniqueSlug(
                  String(candidate['id']),
                  new Set(fresh.items.map((i) => String(i['id']))),
                ),
              };
            }
            // A new orderable item's order was derived from the pre-save
            // snapshot; recompute it against the fresh collection so a
            // concurrent add cannot leave two items sharing one order.
            if (!itemId && spec.orderable) {
              const maxOrder = Math.max(
                0,
                ...fresh.items
                  .filter((i) => String(i['id']) !== String(retryCandidate['id']))
                  .map((i) => Number(i['order'] ?? 0)),
              );
              retryCandidate = { ...retryCandidate, order: maxOrder + 1 };
            }
            // If the item was deleted remotely since the editor opened,
            // mapping over the fresh list would silently drop the edit
            // while afterSave() still claimed success (and cleared the
            // draft). Stop instead, keeping the editor and draft intact.
            if (itemId && !fresh.items.some((i) => String(i['id']) === itemId)) {
              toast({
                kind: 'error',
                text: 'Not saved — this item was deleted on GitHub since you opened it. Your edits stay here as a draft; copy anything you need, then leave without saving.',
              });
              return;
            }
            // A renamed id was checked against the pre-save snapshot
            // only; if another item claimed that id remotely since the
            // editor opened (one way this 409 arose), the field merge
            // below would write two items with the same id and break
            // the build's unique-id gate. Unlike a new item's
            // auto-derived slug, a rename is the owner's chosen URL —
            // stop and let them pick another instead of silently
            // uniquing it.
            if (
              itemId &&
              fresh.items.some(
                (i) =>
                  String(i['id']) !== itemId &&
                  String(i['id']) === String(candidate['id']),
              )
            ) {
              toast({
                kind: 'error',
                text: `Not saved — another item now uses the id "${String(candidate['id'])}" on GitHub. Your edits stay here as a draft; change the id, then save again.`,
              });
              return;
            }
            // Overlay only the fields this edit actually changed (vs the
            // baseline the editor opened with) onto the fresh item, like
            // CollectionView's 409 retry: replacing the whole item with
            // the pre-conflict candidate would revert concurrent edits
            // to its other fields made since the editor opened.
            const mergedCandidate = (): Item => {
              const freshItem = fresh.items.find((i) => String(i['id']) === itemId);
              if (!freshItem) return retryCandidate;
              let baseItem: Item = {};
              try {
                baseItem = JSON.parse(baseline) as Item;
              } catch {
                return retryCandidate;
              }
              const out: Item = { ...freshItem };
              for (const k of new Set([
                ...Object.keys(baseItem),
                ...Object.keys(retryCandidate),
              ])) {
                if (JSON.stringify(retryCandidate[k]) === JSON.stringify(baseItem[k])) continue;
                if (k in retryCandidate) out[k] = retryCandidate[k];
                else delete out[k];
              }
              return out;
            };
            const freshNext = itemId
              ? fresh.items.map((i) => (String(i['id']) === itemId ? mergedCandidate() : i))
              : [
                  ...fresh.items.filter((i) => String(i['id']) !== String(retryCandidate['id'])),
                  retryCandidate,
                ];
            await store.saveCollection(spec, freshNext, message);
            afterSave();
          } catch (e2) {
            toast({ kind: 'error', text: e2 instanceof Error ? e2.message : 'Save failed.' });
          }
        } else {
          // Declining the retry was a silent no-op: no toast said the
          // save had not landed (CollectionView already reports this
          // outcome). The edits stay in the editor/draft; saving again
          // re-offers applying them on top of the newest version.
          toast({
            kind: 'error',
            text: 'Not saved — the version on GitHub changed since you opened this. Your edits stay here; press Save again to apply them on top of the newest version.',
          });
        }
      } else {
        toast({ kind: 'error', text: e instanceof Error ? e.message : 'Save failed.' });
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  function afterSave() {
    try {
      localStorage.removeItem(draftKey);
    } catch {
      /* ignore */
    }
    toast({
      kind: 'ok',
      text: 'Saved. Your site updates in about a minute.',
      linkHref: store.client.actionsUrl(),
      linkLabel: 'Watch the update',
    });
    onDone();
  }

  function cancel() {
    if (savingRef.current) return; // let the in-flight save land first
    const dirty = value && JSON.stringify(value) !== baseline;
    // With an earlier draft still on offer, autosave never persisted
    // these edits — claiming they "stay as a local draft" would lose
    // them silently. Say so; the earlier draft itself stays stored.
    const message = draftOffer
      ? 'Leave without saving? The edits you just made are not saved as a draft (an earlier draft is still waiting) and will be lost. The earlier draft stays on this device.'
      : 'Leave without saving? Your edits stay as a local draft on this device.';
    if (dirty && !window.confirm(message)) {
      return;
    }
    onDone();
  }

  /* ------------------------------------------------------------ render */
  if (loadError) {
    return (
      <div>
        <div role="alert" className="border border-accent rounded p-4 text-[0.9rem]">
          {loadError}
        </div>
        <button
          type="button"
          onClick={onDone}
          className="mono text-[0.8rem] text-muted hover:text-text mt-4 min-h-[44px]"
        >
          <span aria-hidden="true">←</span> Back to {spec.label}
        </button>
      </div>
    );
  }
  if (!value) {
    return <p className="mono text-[0.8rem] text-muted">Loading from GitHub…</p>;
  }

  const errorCount = Object.keys(errors).length;
  const isSample = value['sample'] === true;

  return (
    <div>
      <button
        type="button"
        onClick={cancel}
        className="mono text-[0.8rem] text-muted hover:text-text min-h-[44px] transition-colors"
      >
        <span aria-hidden="true">←</span> {spec.label}
      </button>

      <div className="flex flex-wrap items-center justify-between gap-4 mt-2">
        <h1 className="h2">
          {itemId ? `Edit ${spec.itemNoun}` : `New ${spec.itemNoun}`}
        </h1>
        {spec.name === 'projects' && (
          <div className="flex gap-1" role="tablist" aria-label="Editor view" onKeyDown={onTabListKeyDown}>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'edit'}
              tabIndex={tab === 'edit' ? 0 : -1}
              onClick={() => setTab('edit')}
              className={`mono text-[0.8rem] px-3 py-2.5 min-h-[44px] transition-colors ${tab === 'edit' ? 'text-accent-text' : 'text-muted hover:text-text'}`}
            >
              Edit
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'preview'}
              tabIndex={tab === 'preview' ? 0 : -1}
              onClick={() => setTab('preview')}
              className={`mono text-[0.8rem] px-3 py-2.5 min-h-[44px] transition-colors ${tab === 'preview' ? 'text-accent-text' : 'text-muted hover:text-text'}`}
            >
              Preview
            </button>
          </div>
        )}
      </div>

      {isSample && (
        <div className="border border-accent rounded p-4 mt-4 text-[0.9rem]">
          This is sample content — it is hidden from the public site. Saving your edits makes
          it yours and publishable; or delete it from the list view.
        </div>
      )}

      {draftOffer && (
        <div className="border border-accent rounded p-4 mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-[0.9rem]">
            You have unsaved edits from an earlier session on this device.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                const dirty = JSON.stringify(value) !== baseline;
                if (
                  dirty &&
                  !window.confirm(
                    'Restore the earlier draft? It will replace the edits you just made in this session.',
                  )
                ) {
                  return;
                }
                setValue(draftOffer);
                slugTouched.current = true;
                // Save-time errors describe the pre-restore edits, not
                // the restored draft: leaving them marks fields that
                // may now be valid (and keeps the error banner up).
                // Clear them like an edit does — full validation still
                // runs on the next save.
                setErrors({});
                setDraftOffer(null);
              }}
              className="mono text-[0.75rem] bg-accent text-accent-ink rounded px-3 py-2.5 min-h-[44px] hover:opacity-90 transition-opacity"
            >
              Restore them
            </button>
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.removeItem(draftKey);
                } catch {
                  /* ignore */
                }
                setDraftOffer(null);
              }}
              className="mono text-[0.75rem] border border-line-strong text-muted hover:text-text rounded px-3 py-2.5 min-h-[44px] transition-colors"
            >
              Discard them
            </button>
          </div>
        </div>
      )}

      {errorCount > 0 && (
        <div
          id="editor-errors"
          tabIndex={-1}
          role="alert"
          className="border border-accent rounded p-4 mt-4 text-[0.9rem] outline-none"
        >
          {errorCount === 1 ? 'One field needs attention' : `${errorCount} fields need attention`} —
          each is marked below in the form.
        </div>
      )}

      {tab === 'preview' ? (
        <div className="mt-6 border hairline rounded p-4 sm:p-8 bg-ink">
          <p className="mono text-[0.72rem] text-muted uppercase tracking-widest mb-6">
            Preview — exactly how the live page renders this
          </p>
          <Preview spec={spec} value={value} />
        </div>
      ) : (
        <form
          className="mt-8 space-y-7 max-w-2xl"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          noValidate
        >
          {specWithOptions.fields.map((f: FieldSpec) => (
            <Field
              key={f.key}
              spec={f}
              value={value[f.key]}
              onChange={(v) => setField(f.key, v)}
              error={errors[f.key]}
              errorsByPath={errors}
              suggestions={suggestions[f.key] ?? []}
              openPicker={openPicker}
            />
          ))}

          {/* slug, editable but auto-maintained */}
          <div>
            <label htmlFor="item-slug" className="mono text-[0.8rem] text-text block mb-2">
              Web address (slug)
            </label>
            <input
              id="item-slug"
              type="text"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="off"
              value={String(value['id'] ?? '')}
              onChange={(e) => {
                slugTouched.current = true;
                setField('id', e.target.value);
              }}
              className="w-full bg-panel border border-line-strong rounded px-3.5 py-3 text-text mono text-[1rem]"
              aria-invalid={errors['id'] ? true : undefined}
              aria-describedby={errors['id'] ? 'item-slug-err' : 'item-slug-help'}
            />
            {errors['id'] && (
              <p id="item-slug-err" className="text-[0.85rem] text-accent-text mt-1.5">
                {errors['id']}
              </p>
            )}
            <p id="item-slug-help" className="mono text-[0.72rem] text-muted mt-1.5">
              Fills in from the title on its own. Changing it after publishing breaks old links to
              this page.
            </p>
          </div>
        </form>
      )}

      {/* sticky save bar */}
      <div className="fixed bottom-0 left-0 right-0 border-t hairline bg-ink z-30">
        <div className="wrap flex items-center justify-between gap-3 py-3">
          <button
            type="button"
            onClick={cancel}
            className="mono text-[0.8rem] text-muted hover:text-text px-3 py-2.5 min-h-[44px] transition-colors"
          >
            Cancel
          </button>
          <div className="flex items-center gap-4">
            {spec.publishable && (
              <label className="flex items-center gap-2 cursor-pointer min-h-[44px]">
                <input
                  type="checkbox"
                  disabled={saving}
                  checked={value['published'] === true}
                  onChange={(e) => setField('published', e.target.checked)}
                  className="w-4 h-4 accent-[var(--c-accent)]"
                />
                <span className="mono text-[0.8rem]">Published</span>
              </label>
            )}
            <button
              type="button"
              onClick={() => void save()}
              disabled={saving}
              className="mono text-[0.85rem] bg-accent text-accent-ink rounded px-6 py-3 min-h-[44px] disabled:opacity-60 hover:opacity-90 transition-opacity"
            >
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      </div>

      {picker && (
        <MediaPicker
          kind={picker.kind}
          dir={picker.dir}
          onPick={picker.onPick}
          onClose={() => setPicker(null)}
        />
      )}
    </div>
  );
}
