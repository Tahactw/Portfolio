import { registerScene } from '../reference-engine';

const SCENE_ID = 'interactive';
const REDUCED_MOTION_PROGRESS = 0.65;
const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

interface BalloonState {
  element: SVGElement;
  depth: number;
  drift: number;
  start: number;
  end: number;
}

let frame: HTMLElement | null = null;
let horizontalGuide: HTMLElement | null = null;
let verticalGuide: HTMLElement | null = null;
let moveIcon: HTMLElement | null = null;
let handles: HTMLElement[] = [];
let balloons: BalloonState[] = [];
let currentProgress = 0;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function clamp01(value: number): number {
  return Number.isNaN(value) ? 0 : clamp(value, 0, 1);
}

function rangeProgress(value: number, start: number, end: number): number {
  return clamp01((value - start) / (end - start));
}

function smootherstep(value: number): number {
  const t = clamp01(value);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function parseNumber(value: string | undefined, fallback: number): number {
  if (value === undefined || value.trim() === '') return fallback;

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/** Render is a deterministic function of progress; scrolling alone drives it. */
function render(p: number): void {
  const progress = clamp01(p);
  const expansion = smootherstep(rangeProgress(progress, 0.05, 0.85));
  const chromeExit = 1 - smootherstep(rangeProgress(progress, 0.88, 1));

  frame?.style.setProperty('--frame-progress', expansion.toFixed(5));

  // The crosshair opens with the frame, then quietly leaves before full bleed.
  const guideScale = 0.16 + expansion * 0.84;
  const guideVisibility =
    smootherstep(rangeProgress(progress, 0, 0.12)) * chromeExit;
  const guideOpacity = guideVisibility * (0.2 + expansion * 0.45);

  if (horizontalGuide) {
    horizontalGuide.style.transform = `scaleX(${guideScale.toFixed(5)})`;
    horizontalGuide.style.opacity = guideOpacity.toFixed(4);
  }

  if (verticalGuide) {
    verticalGuide.style.transform = `scaleY(${guideScale.toFixed(5)})`;
    verticalGuide.style.opacity = guideOpacity.toFixed(4);
  }

  // Individual transform properties preserve any CSS positioning transforms.
  const handleScale = 0.9 + expansion * 0.1;
  const handleOpacity = (0.65 + expansion * 0.35) * chromeExit;

  for (const handle of handles) {
    handle.style.scale = handleScale.toFixed(4);
    handle.style.opacity = handleOpacity.toFixed(4);
  }

  if (moveIcon) {
    const rotation = -8 + progress * 16;
    const scale = 0.96 + Math.sin(progress * Math.PI) * 0.08;

    moveIcon.style.rotate = `${rotation.toFixed(3)}deg`;
    moveIcon.style.scale = scale.toFixed(4);
    moveIcon.style.opacity = chromeExit.toFixed(4);
  }

  balloons.forEach((balloon, index) => {
    const { element, depth, drift, start, end } = balloon;
    const localProgress = rangeProgress(progress, start, end);

    // Staggered local travel prevents the balloons from moving in lockstep.
    const translateY = (140 - localProgress * 400) * depth;
    const translateX =
      Math.sin(progress * Math.PI * 2 * depth + index) * drift;
    const rotation =
      Math.sin(localProgress * Math.PI * 2 + index * 0.65) *
      (1.5 + depth * 2.5);

    const fadeIn = smootherstep(rangeProgress(localProgress, 0, 0.16));
    const fadeOut =
      1 - smootherstep(rangeProgress(localProgress, 0.72, 1));
    const depthOpacity = 0.3 + depth * 0.7;
    const opacity = depthOpacity * fadeIn * fadeOut;

    element.style.transform =
      `translate(${translateX.toFixed(3)}px, ${translateY.toFixed(3)}px) ` +
      `rotate(${rotation.toFixed(3)}deg)`;
    element.style.opacity = opacity.toFixed(4);
  });
}

function renderCurrentProgress(): void {
  render(
    reducedMotionQuery.matches ? REDUCED_MOTION_PROGRESS : currentProgress,
  );
}

function refreshRefs(): void {
  const root = document.querySelector<HTMLElement>(
    '.ref-scene[data-scene="interactive"]',
  );

  frame =
    root?.querySelector<HTMLElement>('.ref-select-frame') ?? null;
  horizontalGuide =
    root?.querySelector<HTMLElement>('.ref-select-frame__guide--h') ?? null;
  verticalGuide =
    root?.querySelector<HTMLElement>('.ref-select-frame__guide--v') ?? null;
  moveIcon =
    root?.querySelector<HTMLElement>('.ref-select-frame__move') ?? null;
  handles = root
    ? Array.from(
        root.querySelectorAll<HTMLElement>('.ref-select-frame__handle'),
      )
    : [];

  const balloonElements = root
    ? Array.from(root.querySelectorAll<SVGElement>('.ref-balloon'))
    : [];
  const denominator = Math.max(1, balloonElements.length - 1);

  balloons = balloonElements.map((element, index) => {
    const order = index / denominator;

    return {
      element,
      depth: clamp(parseNumber(element.dataset.depth, 0.6), 0.35, 1),
      drift: clamp(parseNumber(element.dataset.drift, 18), 0, 64),
      start: order * 0.12,
      end: 0.82 + order * 0.16,
    };
  });

  // Newly swapped-in DOM must immediately reflect the current scene state.
  renderCurrentProgress();
}

function init(): void {
  // currentProgress is cleared on astro:before-swap and re-populated by engine
  // mount/refresh before astro:page-load init renders the active state.
  refreshRefs();
}

function handleResize(): void {
  renderCurrentProgress();
}

function handleMotionPreferenceChange(): void {
  renderCurrentProgress();
}

init();
document.addEventListener('astro:page-load', init);
document.addEventListener('astro:before-swap', () => { currentProgress = 0; });
window.addEventListener('resize', handleResize, { passive: true });
reducedMotionQuery.addEventListener('change', handleMotionPreferenceChange);

registerScene({
  id: SCENE_ID,
  onProgress: (p: number): void => {
    currentProgress = clamp01(p);
    renderCurrentProgress();
  },
});