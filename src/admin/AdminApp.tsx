/**
 * Admin panel root. Handles the token gate, top-level navigation between
 * dashboard / collection / editor / profile / media views, and toasts.
 * Loaded only on /admin as its own chunk.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { GitHubClient } from './github';
import { REPO_BRANCH, REPO_NAME, REPO_OWNER } from '../config';
import { StoreProvider } from './store';
import Login from './Login';
import Dashboard from './Dashboard';
import CollectionView from './CollectionView';
import ItemEditor from './ItemEditor';
import ProfileEditor from './ProfileEditor';
import MediaLibrary from './MediaLibrary';
import { collections } from './schema';
import type { CollectionSpec } from './schema';
import { ToastProvider } from './Toast';

const TOKEN_KEY = 'portfolio-admin-token';

export type View =
  | { name: 'dashboard' }
  | { name: 'collection'; spec: CollectionSpec }
  | { name: 'edit'; spec: CollectionSpec; itemId: string | null }
  | { name: 'profile' }
  | { name: 'media' };

function readToken(): string | null {
  // Each tier guarded separately: a blocked sessionStorage must not hide a
  // remembered localStorage token (and vice versa).
  try {
    const session = sessionStorage.getItem(TOKEN_KEY);
    if (session) return session;
  } catch {
    /* fall through to the remembered tier */
  }
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export default function AdminApp() {
  const [token, setToken] = useState<string | null>(readToken);
  const [view, setView] = useState<View>({ name: 'dashboard' });
  const [profileDirty, setProfileDirty] = useState(false);
  const [itemUnsaved, setItemUnsaved] = useState(false);

  // Profile edits have no local draft: leaving via the header must get the
  // same confirmation the editor's own Cancel/← Dashboard buttons ask for.
  // ItemEditor normally autosaves a draft, but while an earlier draft is
  // on offer autosave is paused and new edits exist only in memory — it
  // reports that via onUnsavedChange so the header warns too. (The forced
  // signOut passed to the store stays unguarded.)
  const confirmLeaveProfile = useCallback(() => {
    if (view.name === 'profile' && profileDirty) {
      return window.confirm('Leave without saving? Your changes will be lost.');
    }
    if (view.name === 'edit' && itemUnsaved) {
      return window.confirm(
        'Leave without saving? The edits you just made are not saved as a draft (an earlier draft is still waiting) and will be lost. The earlier draft stays on this device.',
      );
    }
    return true;
  }, [view.name, profileDirty, itemUnsaved]);

  const signIn = useCallback((t: string, remember: boolean) => {
    // The chosen tier must be the only one holding a token: a stale token
    // left in the other tier (e.g. remembered in one tab, then a
    // session-only sign-in in another) would resurrect on the next visit
    // once the session tier clears, undoing the session-only choice.
    try {
      if (remember) localStorage.setItem(TOKEN_KEY, t);
      else sessionStorage.setItem(TOKEN_KEY, t);
    } catch {
      /* storage unavailable: the session just won't persist */
    }
    try {
      if (remember) sessionStorage.removeItem(TOKEN_KEY);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
    setToken(t);
  }, []);

  const signOut = useCallback(() => {
    // Guarded separately so one blocked tier cannot strand the other.
    try {
      sessionStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
    setToken(null);
    setView({ name: 'dashboard' });
  }, []);

  // scroll to top on view change — matters on long forms on phones
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view]);

  // One client per token: a fresh instance on every render (each view
  // change) churned every store callback identity and the context value,
  // re-rendering all consumers for no reason.
  const client = useMemo(
    () =>
      token
        ? new GitHubClient(token, {
            owner: REPO_OWNER,
            repo: REPO_NAME,
            branch: REPO_BRANCH,
          })
        : null,
    [token],
  );

  if (!token || !client) {
    return (
      <ToastProvider>
        <Login onSignedIn={signIn} />
      </ToastProvider>
    );
  }

  return (
    <ToastProvider>
      <StoreProvider client={client} signOut={signOut}>
        <div className="min-h-screen bg-ink text-text">
          <header className="border-b hairline sticky top-0 bg-ink z-20">
            <div className="wrap flex items-center justify-between gap-4 py-3">
              <button
                type="button"
                onClick={() => {
                  if (confirmLeaveProfile()) setView({ name: 'dashboard' });
                }}
                className="mono text-[0.8rem] font-medium tracking-widest hover:text-accent-text transition-colors min-h-[44px]"
              >
                ADMIN<span className="text-accent">·</span>PANEL
              </button>
              <nav className="flex items-center gap-1">
                <a
                  href={import.meta.env.BASE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mono text-[0.75rem] text-muted hover:text-text px-3 py-2.5 min-h-[44px] inline-flex items-center"
                  aria-label="View site (opens in a new tab)"
                >
                  View site <span aria-hidden="true">↗</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    if (confirmLeaveProfile()) signOut();
                  }}
                  className="mono text-[0.75rem] text-muted hover:text-text px-3 py-2.5 min-h-[44px]"
                >
                  Sign out
                </button>
              </nav>
            </div>
          </header>

          <main className="wrap py-6 sm:py-10 pb-28">
            {view.name === 'dashboard' && (
              <Dashboard
                onOpenCollection={(spec) => setView({ name: 'collection', spec })}
                onOpenProfile={() => setView({ name: 'profile' })}
                onOpenMedia={() => setView({ name: 'media' })}
              />
            )}
            {view.name === 'collection' && (
              <CollectionView
                spec={view.spec}
                onBack={() => setView({ name: 'dashboard' })}
                onEdit={(itemId) => setView({ name: 'edit', spec: view.spec, itemId })}
              />
            )}
            {view.name === 'edit' && (
              <ItemEditor
                spec={view.spec}
                itemId={view.itemId}
                onDone={() => setView({ name: 'collection', spec: view.spec })}
                onUnsavedChange={setItemUnsaved}
              />
            )}
            {view.name === 'profile' && (
              <ProfileEditor
                onDone={() => setView({ name: 'dashboard' })}
                onDirtyChange={setProfileDirty}
              />
            )}
            {view.name === 'media' && <MediaLibrary onBack={() => setView({ name: 'dashboard' })} />}
          </main>
        </div>
      </StoreProvider>
    </ToastProvider>
  );
}

export { collections };
