// Finale scene (Kimi-generated, hand-reviewed). Scrub-tied, reversible; scroll position is the only time source.
import { registerScene } from '../reference-engine';

let scene: HTMLElement | null = null;
let cta: HTMLElement | null = null;
let currentProgress = 0;

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

function clamp01(value: number): number {
  return Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
}

function smootherstep(value: number): number {
  const t = clamp01(value);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function refreshRefs(): void {
  scene = document.querySelector<HTMLElement>(
    '.ref-scene[data-scene="finale"]',
  );
  cta = scene?.querySelector<HTMLElement>('.ref-finale__cta') ?? null;
}

function render(p: number): void {
  if (!cta) return;

  const progress = clamp01(p);
  const reveal = smootherstep((progress - 0.25) / 0.25);
  const opacity = progress <= 0.25 ? 0 : reveal;
  const translateY = 24 * (1 - reveal);
  const scale = 0.96 + 0.04 * reveal;

  cta.style.opacity = String(opacity);
  cta.style.transform = `translateY(${translateY}px) scale(${scale})`;
  // Pointer parity for keyboard/AT: below the reveal threshold the CTA is
  // invisible (opacity 0 until progress 0.25) yet its mailto link stayed
  // tabbable with an invisible focus ring. inert removes it from tab order
  // and the accessibility tree until it is actually presented; the static /
  // reduced-motion / no-JS paths never load this module, so the CTA stays
  // reachable there by default.
  const interactive = opacity >= 0.5;
  cta.style.pointerEvents = interactive ? 'auto' : 'none';
  // Reverse scroll can cross the threshold while the mailto link inside
  // the CTA container holds keyboard focus. Release that focus before
  // inert lands, so it never stays stranded on an invisible link (Enter
  // would fire mailto unseen) in browsers that do not blur on inert.
  if (!interactive && cta.contains(document.activeElement)) {
    (document.activeElement as HTMLElement).blur();
  }
  cta.toggleAttribute('inert', !interactive);
}

function renderCurrent(): void {
  render(reducedMotion.matches ? 1 : currentProgress);
}

registerScene({
  id: 'finale',
  onProgress(p: number): void {
    currentProgress = clamp01(p);
    renderCurrent();
  },
});

function init(): void {
  refreshRefs();
  renderCurrent();
}

document.addEventListener('astro:page-load', init);
document.addEventListener('astro:before-swap', () => { currentProgress = 0; });
window.addEventListener('resize', renderCurrent, { passive: true });
reducedMotion.addEventListener('change', renderCurrent);

init();