import type { KeyboardEvent } from 'react';

/**
 * Arrow/Home/End navigation for the admin's two-tab tablists, per the
 * WAI-ARIA tabs pattern the role="tablist"/role="tab" markup promises:
 * only the selected tab is in the tab order (roving tabindex at the
 * call site), arrows move between tabs, and activation follows focus
 * by clicking the newly focused tab so each tab's own onClick (state
 * change, stale-error clearing) still runs exactly as a tap would.
 */
export function onTabListKeyDown(e: KeyboardEvent<HTMLDivElement>): void {
  if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
  const tabs = Array.from(
    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'),
  );
  const current = tabs.indexOf(document.activeElement as HTMLButtonElement);
  if (current === -1 || tabs.length === 0) return;
  e.preventDefault();
  const next =
    e.key === 'Home'
      ? 0
      : e.key === 'End'
        ? tabs.length - 1
        : (current + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
  tabs[next]?.focus();
  tabs[next]?.click();
}
