// Free-time scene (Kimi-generated, hand-reviewed). Scrub-tied, reversible; scroll position is the only time source.
import { registerScene } from '../reference-engine';

interface CardRef {
  element: HTMLElement;
  depth: number;
  tilt: number;
  x: number;
  y: number;
}

let stage: HTMLElement | null = null;
let cards: CardRef[] = [];
let currentProgress = 0;

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const clamp01 = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
};

const smootherstep = (value: number): number => {
  const t = clamp01(value);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

function readNumber(
  element: HTMLElement,
  attribute: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const raw = element.getAttribute(attribute);
  if (raw === null || raw.trim() === '') return fallback;

  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;

  return Math.min(max, Math.max(min, value));
}

function refreshRefs(): void {
  const scene = document.querySelector<HTMLElement>(
    '.ref-scene[data-scene="free-time"]',
  );
  const nextStage = scene?.querySelector<HTMLElement>('div.ref-freetime') ?? null;

  stage = nextStage;

  if (!nextStage) {
    cards = [];
    return;
  }

  cards = Array.from(
    nextStage.querySelectorAll<HTMLElement>('figure.ref-freetime__card'),
  ).map((element) => ({
    element,
    depth: readNumber(element, 'data-depth', 0.65, 0.35, 1),
    tilt: readNumber(element, 'data-tilt', 0, -5, 5),
    x: readNumber(element, 'data-x', 0, -38, 38),
    y: readNumber(element, 'data-y', 0, -30, 30),
  }));

  // Card anchor positions are static per DOM refresh; write the layout
  // properties once here so render() only touches transform/opacity per
  // scroll tick, like every sibling scene.
  cards.forEach((card) => {
    card.element.style.left = `${50 + card.x}%`;
    card.element.style.top = `${50 + card.y}%`;
  });
}

function render(progress: number): void {
  if (!stage) return;

  const p = clamp01(progress);
  const eased = smootherstep(p);
  const exit = smootherstep((p - 0.85) / 0.15);

  cards.forEach((card, index) => {
    const driftX = (-14 + 28 * eased) * card.depth;
    const driftY = (6 - 12 * eased) * card.depth;
    const rotation = card.tilt + Math.sin(p * Math.PI) * 2 * card.depth;
    const baseScale = 0.92 + 0.08 * card.depth;
    const scale = baseScale * (1 + 0.04 * eased);

    const entrance = smootherstep((p - index * 0.03) / 0.18);
    const opacity = entrance * (1 - 0.75 * exit);

    card.element.style.opacity = (Number.isFinite(opacity)
      ? opacity
      : 0
    ).toFixed(4);
    card.element.style.transform =
      `translate(-50%, -50%) translate3d(${driftX.toFixed(4)}vw, ${driftY.toFixed(4)}vh, 0) ` +
      `rotate(${rotation.toFixed(4)}deg) scale(${scale.toFixed(5)})`;
  });
}

function renderCurrent(): void {
  render(reducedMotion.matches ? 0.5 : currentProgress);
}

registerScene({
  id: 'free-time',
  onProgress(progress: number) {
    currentProgress = clamp01(progress);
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