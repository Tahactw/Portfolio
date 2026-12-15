// Dimensions scene (Kimi-generated, hand-reviewed). Scrub-tied, reversible;
// scroll position is the only time source.
import { registerScene } from '../reference-engine';

const SCENE_SELECTOR = '.ref-scene[data-scene="dimensions"]';
const CELL_COUNT = 7;
const CELL_STAGGER = 0.03;
const MAX_CELL_DELAY = (CELL_COUNT - 1) * CELL_STAGGER;

const PHASE_A_START = 0.05;
const PHASE_A_END = 0.4;
const PHASE_B_START = 0.5;
const PHASE_B_END = 0.85;

const PHASE_A_MIDPOINT = (PHASE_A_START + PHASE_A_END) / 2;
const PHASE_B_MIDPOINT = (PHASE_B_START + PHASE_B_END) / 2;
const TEXT_CROSSFADE_WIDTH = 0.08;
const TEXT_TRANSLATE = 0.32;
const REDUCED_MOTION_PROGRESS = 0.85;

type BandName = 'top' | 'bottom';
type Dimension = '2D' | '3D' | '4D';

interface CellRefs {
  band: BandName;
  index: number;
  square: SVGGElement;
  cube: SVGGElement;
  tesseract: SVGGElement;
}

interface TextItemRefs {
  element: HTMLElement;
  dimension: Dimension;
}

let sceneRoot: HTMLElement | null = null;
let stage: HTMLElement | null = null;
let cells: CellRefs[] = [];
let wordItems: TextItemRefs[] = [];
let captionItems: TextItemRefs[] = [];
let currentProgress = 0;

const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

function clamp01(value: number): number {
  if (!Number.isFinite(value)) {
    return value === Infinity ? 1 : 0;
  }

  return Math.min(1, Math.max(0, value));
}

function smootherstep(value: number): number {
  const t = clamp01(value);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function mix(from: number, to: number, amount: number): number {
  return from + (to - from) * amount;
}

function cssNumber(value: number): string {
  return value.toFixed(5);
}

function isDimension(value: string | undefined): value is Dimension {
  return value === '2D' || value === '3D' || value === '4D';
}

function collectCells(band: BandName): CellRefs[] {
  const collected: CellRefs[] = [];

  if (!sceneRoot) {
    return collected;
  }

  const bandElement = sceneRoot.querySelector<HTMLElement>(
    `.ref-dim__band--${band}`,
  );

  if (!bandElement) {
    return collected;
  }

  bandElement
    .querySelectorAll<SVGSVGElement>('svg.ref-dim__cell')
    .forEach((cellElement, index) => {
      const square = cellElement.querySelector<SVGGElement>(
        '.ref-dim__shape--square',
      );
      const cube = cellElement.querySelector<SVGGElement>(
        '.ref-dim__shape--cube',
      );
      const tesseract = cellElement.querySelector<SVGGElement>(
        '.ref-dim__shape--tesseract',
      );

      if (square && cube && tesseract) {
        collected.push({ band, index, square, cube, tesseract });
      }
    });

  return collected;
}

function collectTextItems(selector: string): TextItemRefs[] {
  const collected: TextItemRefs[] = [];

  if (!sceneRoot) {
    return collected;
  }

  sceneRoot.querySelectorAll<HTMLElement>(selector).forEach((element) => {
    const dimension = element.dataset.dim;

    if (isDimension(dimension)) {
      collected.push({ element, dimension });
    }
  });

  return collected;
}

function setShapeState(
  shape: SVGGElement,
  opacity: number,
  scale: number,
): void {
  shape.style.opacity = cssNumber(clamp01(opacity));
  shape.style.transform = `scale(${cssNumber(scale)})`;
  shape.style.transformOrigin = '50% 50%';
}

function getCellPhaseProgress(
  progress: number,
  phaseStart: number,
  phaseEnd: number,
  cell: CellRefs,
): number {
  const delayIndex =
    cell.band === 'top' ? cell.index : CELL_COUNT - 1 - cell.index;
  const delay = delayIndex * CELL_STAGGER;
  const duration = phaseEnd - phaseStart - MAX_CELL_DELAY;

  if (duration <= 0) {
    return 0;
  }

  return smootherstep((progress - phaseStart - delay) / duration);
}

function renderCell(cell: CellRefs, progress: number): void {
  const phaseA = getCellPhaseProgress(
    progress,
    PHASE_A_START,
    PHASE_A_END,
    cell,
  );
  const phaseB = getCellPhaseProgress(
    progress,
    PHASE_B_START,
    PHASE_B_END,
    cell,
  );

  const squareScale = mix(1, 0.82, phaseA);
  const cubeScale =
    phaseB > 0
      ? mix(1, 0.82, phaseB)
      : mix(1.18, 1, phaseA);
  const tesseractScale = mix(1.18, 1, phaseB);

  setShapeState(cell.square, 1 - phaseA, squareScale);
  setShapeState(cell.cube, phaseA * (1 - phaseB), cubeScale);
  setShapeState(cell.tesseract, phaseB, tesseractScale);
}

function getTextSwapProgress(progress: number, midpoint: number): number {
  const start = midpoint - TEXT_CROSSFADE_WIDTH / 2;
  return smootherstep((progress - start) / TEXT_CROSSFADE_WIDTH);
}

function renderTextItem(
  item: TextItemRefs,
  firstSwap: number,
  secondSwap: number,
): void {
  let opacity = 0;
  let scale = 1;
  let translateY = 0;

  if (item.dimension === '2D') {
    opacity = 1 - firstSwap;
    scale = mix(1, 1.08, firstSwap);
    translateY = -TEXT_TRANSLATE * firstSwap;
  } else if (item.dimension === '3D') {
    opacity = firstSwap * (1 - secondSwap);

    if (secondSwap > 0) {
      scale = mix(1, 1.08, secondSwap);
      translateY = -TEXT_TRANSLATE * secondSwap;
    } else {
      scale = mix(0.92, 1, firstSwap);
      translateY = TEXT_TRANSLATE * (1 - firstSwap);
    }
  } else {
    opacity = secondSwap;
    scale = mix(0.92, 1, secondSwap);
    translateY = TEXT_TRANSLATE * (1 - secondSwap);
  }

  item.element.style.opacity = cssNumber(clamp01(opacity));
  item.element.style.transform =
    `translateY(${cssNumber(translateY)}em) scale(${cssNumber(scale)})`;
  item.element.style.transformOrigin = '50% 50%';
}

function render(progress: number): void {
  if (!sceneRoot) {
    return;
  }

  const p = clamp01(progress);

  if (stage) {
    const stageScale = mix(0.98, 1.02, smootherstep(p));
    stage.style.transform = `scale(${cssNumber(stageScale)})`;
    stage.style.transformOrigin = '50% 50%';
  }

  cells.forEach((cell) => renderCell(cell, p));

  const firstSwap = getTextSwapProgress(p, PHASE_A_MIDPOINT);
  const secondSwap = getTextSwapProgress(p, PHASE_B_MIDPOINT);

  wordItems.forEach((item) => {
    renderTextItem(item, firstSwap, secondSwap);
  });
  captionItems.forEach((item) => {
    renderTextItem(item, firstSwap, secondSwap);
  });
}

function getRenderProgress(): number {
  return reducedMotionQuery.matches
    ? REDUCED_MOTION_PROGRESS
    : currentProgress;
}

function refreshRefs(): void {
  sceneRoot = document.querySelector<HTMLElement>(SCENE_SELECTOR);
  stage = sceneRoot?.querySelector<HTMLElement>('.ref-dim') ?? null;
  cells = [];
  wordItems = [];
  captionItems = [];

  if (sceneRoot) {
    cells = [...collectCells('top'), ...collectCells('bottom')];
    wordItems = collectTextItems('.ref-dim__word-item');
    captionItems = collectTextItems('.ref-dim__caption-item');
  }

  render(getRenderProgress());
}

function renderCurrentProgress(): void {
  render(getRenderProgress());
}

function init(): void {
  refreshRefs();
}

registerScene({
  id: 'dimensions',
  onProgress(progress) {
    currentProgress = clamp01(progress);
    render(getRenderProgress());
  },
});

window.addEventListener('resize', renderCurrentProgress, { passive: true });
reducedMotionQuery.addEventListener('change', renderCurrentProgress);
document.addEventListener('astro:page-load', init);
document.addEventListener('astro:before-swap', () => { currentProgress = 0; });

init();
