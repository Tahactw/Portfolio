import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';

export interface Toast {
  id: number;
  kind: 'ok' | 'error';
  text: string;
  linkHref?: string;
  linkLabel?: string;
}

interface ToastValue {
  toast: (t: Omit<Toast, 'id'>) => void;
}

const Ctx = createContext<ToastValue | null>(null);

export function useToast(): ToastValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useToast outside provider');
  return v;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, number>());
  // Why each toast's auto-dismiss is currently held ('hover' | 'focus').
  // A toast carrying a link ("View deployment") must not vanish under
  // the pointer, or unmount the link/button while it holds keyboard
  // focus and drop focus to <body> mid-action.
  const held = useRef(new Map<number, Set<string>>());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
    held.current.delete(id);
    setToasts((all) => all.filter((x) => x.id !== id));
  }, []);

  const schedule = useCallback(
    (id: number, kind: Toast['kind']) => {
      const timer = window.setTimeout(
        () => dismiss(id),
        kind === 'error' ? 9000 : 6000,
      );
      timers.current.set(id, timer);
    },
    [dismiss],
  );

  const hold = useCallback((id: number, reason: string) => {
    const reasons = held.current.get(id) ?? new Set<string>();
    reasons.add(reason);
    held.current.set(id, reasons);
    const timer = timers.current.get(id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const release = useCallback(
    (id: number, kind: Toast['kind'], reason: string) => {
      const reasons = held.current.get(id);
      reasons?.delete(reason);
      if (reasons && reasons.size > 0) return;
      held.current.delete(id);
      if (!timers.current.has(id)) schedule(id, kind);
    },
    [schedule],
  );

  useEffect(() => {
    const pending = timers.current;
    return () => {
      for (const timer of pending.values()) window.clearTimeout(timer);
      pending.clear();
    };
  }, []);

  const toast = useCallback(
    (t: Omit<Toast, 'id'>) => {
      const id = nextId.current++;
      setToasts((all) => [...all, { ...t, id }]);
      schedule(id, t.kind);
    },
    [schedule],
  );

  return (
    <Ctx.Provider value={{ toast }}>
      {children}
      <div
        className="fixed bottom-4 left-4 right-4 sm:left-auto sm:w-96 z-50 space-y-2"
        role="status"
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            onMouseEnter={() => hold(t.id, 'hover')}
            onMouseLeave={() => release(t.id, t.kind, 'hover')}
            onFocus={() => hold(t.id, 'focus')}
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                release(t.id, t.kind, 'focus');
              }
            }}
            className={`border rounded bg-panel p-4 shadow-lg ${
              t.kind === 'error' ? 'border-accent' : 'border-line-strong'
            }`}
          >
            <div className="flex items-start gap-2">
              <p className="text-[0.9rem] flex-1">{t.text}</p>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Dismiss notification"
                className="mono text-muted hover:text-text w-11 h-11 -my-2.5 -mr-2.5 shrink-0 transition-colors"
              >
                <span aria-hidden="true">✕</span>
              </button>
            </div>
            {t.linkHref && (
              <a
                href={t.linkHref}
                target="_blank"
                rel="noopener noreferrer"
                className="mono text-[0.75rem] text-accent-text hover:underline underline-offset-4 inline-block mt-2"
                aria-label={`${t.linkLabel ?? 'Open'} (opens in a new tab)`}
              >
                {t.linkLabel ?? 'Open'} <span aria-hidden="true">↗</span>
              </a>
            )}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}
