import { useCallback, useEffect, useRef, useState } from 'react';
import { profileFields } from './schema';
import type { MediaKind } from './schema';
import { useStore, GitHubError } from './store';
import type { Item } from './store';
import { useToast } from './Toast';
import { Field } from './fields';
import MediaPicker from './MediaPicker';

interface PickerState {
  kind: MediaKind;
  dir: string;
  onPick: (path: string) => void;
}

export default function ProfileEditor({
  onDone,
  onDirtyChange,
}: {
  onDone: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const store = useStore();
  const { toast } = useToast();
  const [value, setValue] = useState<Item | null>(null);
  const [baseline, setBaseline] = useState<string>('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [picker, setPicker] = useState<PickerState | null>(null);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const loadInFlight = useRef(false);
  const savingRef = useRef(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const focusHeading = useRef(false);

  async function load(isRetry = false) {
    if (loadInFlight.current) return;
    loadInFlight.current = true;
    setLoading(true);
    try {
      const p = await store.loadProfile();
      setValue(p.data);
      setBaseline(JSON.stringify(p.data));
      setLoadError(null);
      // The retry button unmounts with the error block; park focus on the
      // heading (once it mounts) instead of dropping it to <body>.
      if (isRetry) focusHeading.current = true;
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Could not load your profile.');
    } finally {
      loadInFlight.current = false;
      setLoading(false);
    }
  }

  // Report unsaved state upward so the app header (ADMIN·PANEL / Sign out)
  // can apply the same leave confirmation as this editor's own buttons —
  // profile edits have no local draft, so bypassing it loses them.
  useEffect(() => {
    onDirtyChange?.(Boolean(value && JSON.stringify(value) !== baseline));
  }, [value, baseline, onDirtyChange]);
  useEffect(() => () => onDirtyChange?.(false), [onDirtyChange]);

  useEffect(() => {
    if (value && focusHeading.current) {
      focusHeading.current = false;
      headingRef.current?.focus();
    }
  }, [value]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openPicker = useCallback<(kind: MediaKind, dir: string, onPick: (p: string) => void) => void>(
    (kind, dir, onPick) => setPicker({ kind, dir, onPick }),
    [],
  );

  // Editing a field retires its stale save-time error immediately;
  // full validation still runs on the next save (same as ItemEditor).
  const clearError = useCallback((key: string) => {
    setErrors((cur) => {
      if (!cur[key]) return cur;
      const next = { ...cur };
      delete next[key];
      return next;
    });
  }, []);

  async function save() {
    // Single-flight: the Save button disables while saving, but Enter in
    // the form re-fires onSubmit — a second concurrent saveProfile would
    // race the first into a spurious 409.
    if (!value || savingRef.current) return;
    const errs: Record<string, string> = {};
    for (const f of profileFields) {
      const v = value[f.key];
      // Whitespace-only counts as empty: validateProfile's str() rejects
      // it as blank, so catching only '' here let "   " through to a
      // generic save toast instead of this field's inline message.
      if (
        f.required &&
        (v === undefined || v === null || (typeof v === 'string' && !v.trim()))
      ) {
        errs[f.key] = f.requiredMessage ?? `${f.label} is required.`;
      }
    }
    const email = String(value['email'] ?? '');
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errs['email'] = 'That email address does not look complete — check it.';
    }
    const endpoint = String(value['formspreeEndpoint'] ?? '');
    if (endpoint && !/^https:\/\/formspree\.io\//.test(endpoint)) {
      errs['formspreeEndpoint'] = 'The Formspree address must start with https://formspree.io/';
    } else if (endpoint && /\s/.test(endpoint)) {
      // A pasted endpoint with a stray space passes the prefix check
      // above, then validateProfile rejects it at save as a generic
      // toast with no field marked — name it here, like socials below.
      errs['formspreeEndpoint'] = 'Remove spaces from the Formspree address.';
    }
    const categoryValue = value['categories'];
    if (Array.isArray(categoryValue)) {
      const names = categoryValue.map((c) => (typeof c === 'string' ? c : ''));
      if (names.some((c) => !c.trim())) {
        errs['categories'] = 'Remove blank categories — every category needs a name.';
      } else if (names.some((c) => c !== c.trim())) {
        // validateProfile's strArr rejects padded entries (a padded
        // name slips past the duplicate check and renders as a second,
        // visually identical filter pill); flag it inline instead of
        // letting save fail as a generic toast.
        errs['categories'] = 'Remove leading or trailing spaces from category names.';
      } else if (new Set(names).size !== names.length) {
        errs['categories'] = 'Remove duplicate categories — each category name must be unique.';
      }
    }
    // The media picker appends without deduping, so picking the same
    // photo twice reaches save; validateProfile rejects blank, padded
    // and duplicate entries, but only as a generic toast. Name it here,
    // under the field, like categories above.
    const freeTimeValue = value['freeTimePhotos'];
    if (Array.isArray(freeTimeValue)) {
      const photos = freeTimeValue.map((p) => (typeof p === 'string' ? p : ''));
      if (photos.some((p) => !p.trim())) {
        errs['freeTimePhotos'] = 'Remove the blank free-time photo entry — or pick a photo for it.';
      } else if (photos.some((p) => p !== p.trim())) {
        // A padded (non-blank) path was told it was blank, sending the
        // owner hunting for an empty entry that is not there; name the
        // spaces, like categories above.
        errs['freeTimePhotos'] = 'Remove leading or trailing spaces from free-time photo paths.';
      } else if (new Set(photos).size !== photos.length) {
        errs['freeTimePhotos'] = 'The same free-time photo is listed twice — remove one of them.';
      }
    }
    const socials = (value['socials'] as Record<string, unknown> | undefined) ?? {};
    const seenSocialUrls = new Set<string>();
    for (const k of ['github', 'linkedin', 'x'] as const) {
      const link = socials[k];
      if (link !== undefined && link !== null && link !== '') {
        // Require a host after https:// too: a bare "https://" passed
        // the prefix check and only failed in validateProfile's
        // validHttpsUrl, as a generic toast with no field marked.
        if (typeof link !== 'string' || !/^https:\/\//.test(link)) {
          errs[`socials.${k}`] = 'Enter the full address, starting with https://, or leave it empty.';
        } else if (/\s/.test(link)) {
          errs[`socials.${k}`] = 'Remove spaces from the address.';
        } else if (!/^https:\/\/[^\s/?#@]+(?:[/?#]\S*)?$/.test(link)) {
          errs[`socials.${k}`] = 'Enter the full address, starting with https://, or leave it empty.';
        } else if (seenSocialUrls.has(link)) {
          errs[`socials.${k}`] = 'Each social link should point to a different profile.';
        } else {
          seenSocialUrls.add(link);
        }
      }
    }
    setErrors(errs);
    if (Object.keys(errs).length > 0) {
      toast({ kind: 'error', text: 'Not saved yet — a few fields need attention below.' });
      // move focus to the error summary for keyboard/screen-reader users;
      // it mounts with this state update, so focus after the render
      requestAnimationFrame(() => document.getElementById('profile-errors')?.focus());
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setPicker(null);
    try {
      await store.saveProfile(value, 'Update profile');
      toast({
        kind: 'ok',
        text: 'Saved. Your site updates in about a minute.',
        linkHref: store.client.actionsUrl(),
        linkLabel: 'Watch the update',
      });
      onDone();
    } catch (e) {
      if (e instanceof GitHubError && e.status === 409) {
        // Same recovery the collection editors offer: instead of a
        // dead-end reload that loses these edits, confirm, then refetch
        // the newest profile and write this form's values over it —
        // atomically inside the write lock (forceSaveProfile), so no
        // queued write can re-stale the fetched sha in between.
        const retry = window.confirm(
          `${e.message}\n\nLoad the newest version and apply your change on top of it?`,
        );
        if (retry) {
          try {
            await store.forceSaveProfile(value, 'Update profile');
            toast({
              kind: 'ok',
              text: 'Saved. Your site updates in about a minute.',
              linkHref: store.client.actionsUrl(),
              linkLabel: 'Watch the update',
            });
            onDone();
          } catch (e2) {
            toast({ kind: 'error', text: e2 instanceof Error ? e2.message : 'Save failed.' });
          }
        } else {
          // Declining the retry was a silent no-op: no toast said the
          // save had not landed (CollectionView already reports this
          // outcome). The edits stay in the form; saving again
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

  function cancel() {
    if (savingRef.current) return;
    const dirty = value && JSON.stringify(value) !== baseline;
    if (dirty && !window.confirm('Leave without saving? Your changes will be lost.')) {
      return;
    }
    onDone();
  }

  if (loadError && !value) {
    return (
      <div>
        <button
          type="button"
          onClick={onDone}
          className="mono text-[0.8rem] text-muted hover:text-text min-h-[44px] transition-colors"
        >
          <span aria-hidden="true">←</span> Dashboard
        </button>
        <div role="alert" className="border border-accent rounded p-4 mt-4 text-[0.9rem]">
          <p>{loadError}</p>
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
      </div>
    );
  }
  if (!value) return <p className="mono text-[0.8rem] text-muted">Loading from GitHub…</p>;

  return (
    <div>
      <button
        type="button"
        onClick={cancel}
        className="mono text-[0.8rem] text-muted hover:text-text min-h-[44px] transition-colors"
      >
        <span aria-hidden="true">←</span> Dashboard
      </button>
      <h1 ref={headingRef} tabIndex={-1} className="h2 mt-2">Profile &amp; site settings</h1>
      <p className="text-muted text-[0.95rem] mt-2 max-w-xl">
        Everything here appears somewhere on the public site — the hero, the About page, the
        footer, the contact page.
      </p>

      {Object.keys(errors).length > 0 && (
        <div
          id="profile-errors"
          tabIndex={-1}
          role="alert"
          className="border border-accent rounded p-4 mt-4 text-[0.9rem] outline-none"
        >
          {Object.keys(errors).length === 1
            ? 'One field needs attention'
            : `${Object.keys(errors).length} fields need attention`}{' '}
          — each is marked below in the form.
        </div>
      )}

      <form
        className="mt-8 max-w-2xl"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
        noValidate
        aria-busy={saving || undefined}
      >
        <fieldset disabled={saving} className="space-y-7">
        {profileFields.map((f) => (
          <Field
            key={f.key}
            spec={f}
            value={value[f.key]}
            onChange={(v) => {
              clearError(f.key);
              setValue({ ...value, [f.key]: v });
            }}
            error={errors[f.key]}
            openPicker={openPicker}
          />
        ))}

        <fieldset>
          <legend className="mono text-[0.8rem] text-text mb-2">Social links</legend>
          {(['github', 'linkedin', 'x'] as const).map((k) => {
            const socials = (value['socials'] as Record<string, string>) ?? {};
            const error = errors[`socials.${k}`];
            return (
              <div key={k} className="mb-3">
                <label htmlFor={`social-${k}`} className="mono text-[0.72rem] text-muted block mb-1.5 uppercase">
                  {k === 'x' ? 'X (Twitter)' : k}
                </label>
                <input
                  id={`social-${k}`}
                  type="url"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  autoComplete="off"
                  placeholder={`https://${k === 'x' ? 'x' : k}.com/…`}
                  value={socials[k] ?? ''}
                  onChange={(e) => {
                    clearError(`socials.${k}`);
                    setValue({
                      ...value,
                      socials: { ...socials, [k]: e.target.value || undefined },
                    });
                  }}
                  className="w-full bg-panel border border-line-strong rounded px-3.5 py-3 text-text text-[1rem]"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `social-${k}-err` : undefined}
                />
                {error && (
                  <p id={`social-${k}-err`} className="text-[0.85rem] text-accent-text mt-1.5">
                    {error}
                  </p>
                )}
              </div>
            );
          })}
          <p className="mono text-[0.72rem] text-muted">Empty links simply don't appear on the site.</p>
        </fieldset>
        </fieldset>
      </form>

      <div className="fixed bottom-0 left-0 right-0 border-t hairline bg-ink z-30">
        <div className="wrap flex items-center justify-end gap-3 py-3">
          <button
            type="button"
            onClick={cancel}
            disabled={saving}
            className="mono text-[0.8rem] text-muted hover:text-text px-3 py-2.5 min-h-[44px] transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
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
