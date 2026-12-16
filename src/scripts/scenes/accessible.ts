// Accessible scene (Kimi-generated, hand-reviewed). Scrub-tied, reversible;
// scroll position is the only time source.
import { registerScene } from '../reference-engine';

interface IconWindow {
  modifier: 'hand' | 'eye' | 'ear';
  start: number;
  end: number;
}

interface IconRef extends IconWindow {
  svg: SVGSVGElement;
  paths: SVGGeometryElement[];
  lengths: number[];
}

const ICON_WINDOWS: readonly IconWindow[] = [
  { modifier: 'hand', start: 0.05, end: 0.45 },
  { modifier: 'eye', start: 0.3, end: 0.7 },
  { modifier: 'ear', start: 0.55, end: 0.95 },
];

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

let icons: IconRef[] = [];
let currentProgress = 0;

function clamp01(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function smootherstep(value: number): number {
  const t = clamp01(value);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function measurePath(path: SVGGeometryElement): number {
  let length = 1000;

  try {
    const measured = path.getTotalLength();
    if (Number.isFinite(measured) && measured > 0) {
      length = measured;
    }
  } catch {
    length = 1000;
  }

  path.style.strokeDasharray = String(length);
  return length;
}

function render(p: number): void {
  const progress = clamp01(p);

  for (const icon of icons) {
    const windowSize = icon.end - icon.start;
    const iconProgress = smootherstep(
      (progress - icon.start) / windowSize,
    );

    icon.svg.style.opacity = String(0.15 + iconProgress * 0.85);
    icon.svg.style.transform = `translateY(${24 * (1 - iconProgress)}px)`;

    for (let index = 0; index < icon.paths.length; index += 1) {
      const path = icon.paths[index];
      const length = icon.lengths[index];
      if (!path || length === undefined) continue;

      const pathStart = icon.start + index * 0.06 * windowSize;
      const pathDuration = windowSize * 0.7;
      const localProgress = clamp01(
        (progress - pathStart) / pathDuration,
      );
      const easedProgress = smootherstep(localProgress);

      // strokeDasharray is set once in measurePath (refreshRefs runs
      // before every render of fresh refs); only the offset scrubs.
      path.style.strokeDashoffset = String(
        length * (1 - easedProgress),
      );
    }
  }
}

function renderCurrent(): void {
  render(reducedMotion.matches ? 1 : currentProgress);
}

function refreshRefs(): void {
  const scene = document.querySelector<HTMLElement>(
    '.ref-scene[data-scene="accessible"]',
  );
  const container = scene?.querySelector<HTMLElement>('.ref-a11y') ?? null;
  const nextIcons: IconRef[] = [];

  if (container) {
    for (const iconWindow of ICON_WINDOWS) {
      const svg = container.querySelector<SVGSVGElement>(
        `.ref-a11y__icon--${iconWindow.modifier}`,
      );
      if (!svg) continue;

      const paths = Array.from(
        svg.querySelectorAll<SVGGeometryElement>('.ref-a11y__path'),
      );
      const lengths = paths.map(measurePath);

      nextIcons.push({
        ...iconWindow,
        svg,
        paths,
        lengths,
      });
    }
  }

  icons = nextIcons;
  renderCurrent();
}

function init(): void {
  refreshRefs();
}

registerScene({
  id: 'accessible',
  onProgress(p) {
    currentProgress = clamp01(p);
    renderCurrent();
  },
});

document.addEventListener('astro:page-load', init);
document.addEventListener('astro:before-swap', () => { currentProgress = 0; });
// Path lengths are in fixed viewBox units, so a viewport resize cannot
// change them; re-render from the stored lengths like every sibling scene
// instead of re-querying the DOM and re-measuring every path per resize tick.
window.addEventListener('resize', renderCurrent, { passive: true });
reducedMotion.addEventListener('change', renderCurrent);

init();
