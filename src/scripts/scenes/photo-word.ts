// Photo-word scene (Kimi-generated, hand-reviewed). Scrub-tied, reversible; scroll position is the only time source.
import { registerScene } from '../reference-engine';

let giant: HTMLSpanElement | null = null;
let caption: HTMLSpanElement | null = null;
let currentProgress = 0;

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const REDUCED_MOTION_PROGRESS = 0.62;

const clamp01 = (value: number): number =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;

const smootherstep = (value: number): number => {
  const t = clamp01(value);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

function refreshRefs(): void {
  const root = document.querySelector<HTMLElement>(
    '.ref-scene[data-scene="photo-word"]',
  );

  if (!root) {
    giant = null;
    caption = null;
    return;
  }

  giant = root.querySelector<HTMLSpanElement>(
    'p.ref-scene__statement.ref-scene__statement--photo > span.ref-scene__giant',
  );
  caption = root.querySelector<HTMLSpanElement>(
    'p.ref-scene__statement.ref-scene__statement--photo > span.ref-scene__photo-caption',
  );
}

function render(p: number): void {
  const progress = clamp01(p);

  if (giant) {
    const zoomProgress = progress * progress;
    const scale = 0.55 + (3.4 - 0.55) * zoomProgress;
    const backgroundY = 30 + 40 * progress;
    const overflowFade = smootherstep((progress - 0.9) / 0.1);
    const opacity = 1 - 0.15 * overflowFade;

    giant.style.transformOrigin = '50% 50%';
    giant.style.transform = `scale(${scale.toFixed(5)})`;
    giant.style.backgroundPosition = `50% ${backgroundY.toFixed(3)}%`;
    giant.style.opacity = opacity.toFixed(4);
  }

  if (caption) {
    const fadeIn = smootherstep((progress - 0.55) / 0.2);
    const fadeOut = smootherstep((progress - 0.92) / 0.08);
    const opacity = fadeIn * (1 - fadeOut);
    const translateY = 16 * (1 - fadeIn);

    caption.style.opacity = opacity.toFixed(4);
    caption.style.transform = `translateY(${translateY.toFixed(3)}px)`;
  }
}

function renderCurrent(): void {
  render(reducedMotion.matches ? REDUCED_MOTION_PROGRESS : currentProgress);
}

function init(): void {
  refreshRefs();
  renderCurrent();
}

registerScene({
  id: 'photo-word',
  onProgress: (p: number): void => {
    currentProgress = clamp01(p);
    renderCurrent();
  },
});

document.addEventListener('astro:page-load', init);
document.addEventListener('astro:before-swap', () => { currentProgress = 0; });
window.addEventListener('resize', renderCurrent, { passive: true });
reducedMotion.addEventListener('change', renderCurrent);

init();