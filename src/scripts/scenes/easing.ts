import { registerScene } from '../reference-engine';

const SWEEP_START = 0.02;
const SWEEP_END = 0.88;
const FILL_START = 0.82;
const WORD_START = 0.16;
const WORD_END = 0.8;

const BLUE: readonly [number, number, number] = [96, 165, 250];
const TEAL: readonly [number, number, number] = [20, 184, 166];
const GHOST_BORDER = 'rgb(96, 165, 250)';
const GHOST_BACKGROUND = 'rgba(96, 165, 250, 0.08)';

interface WordParts {
  text: HTMLElement;
  block: HTMLElement;
  edge: HTMLElement;
}

let circle: HTMLElement | null = null;
let ghosts: HTMLElement[] = [];
let words: WordParts[] = [];
let currentProgress = 0;

const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');

function clamp01(value: number): number {
  return Number.isNaN(value) ? 0 : Math.min(1, Math.max(0, value));
}

function easeInOutCubic(value: number): number {
  return value < 0.5
    ? 4 * value * value * value
    : 1 - Math.pow(-2 * value + 2, 3) / 2;
}

function smoothstep(value: number): number {
  return value * value * (3 - 2 * value);
}

function mixedBorderColor(amount: number): string {
  const mix = (from: number, to: number): number =>
    Math.round(from + (to - from) * amount);

  return `rgb(${mix(BLUE[0], TEAL[0])}, ${mix(BLUE[1], TEAL[1])}, ${mix(BLUE[2], TEAL[2])})`;
}

function paintDisc(
  element: HTMLElement,
  x: number,
  scale: number,
  opacity: number,
  backgroundColor: string,
  borderColor: string,
): void {
  // CSS owns left/top and consumes --x. JS owns the complete transform, so
  // scaling must retain translateY(-50%), along with opacity and both colors.
  element.style.setProperty('--x', x.toFixed(6));
  element.style.transform = `translateY(-50%) scale(${scale.toFixed(4)})`;
  element.style.opacity = opacity.toFixed(4);
  element.style.backgroundColor = backgroundColor;
  element.style.borderColor = borderColor;
}

function renderWord(word: WordParts, localProgress: number): void {
  const q = clamp01(localProgress);

  if (q <= 0) {
    word.text.style.clipPath = 'inset(0% 100% 0% 0%)';
    word.block.style.left = '0%';
    word.block.style.width = '0%';
    word.edge.style.left = '0%';
    word.edge.style.opacity = '0';
    return;
  }

  if (q >= 1) {
    word.text.style.clipPath = 'inset(0% 0% 0% 0%)';
    word.block.style.left = '100%';
    word.block.style.width = '0%';
    word.edge.style.left = '100%';
    word.edge.style.opacity = '0';
    return;
  }

  word.edge.style.opacity = '1';

  if (q <= 0.5) {
    // Cover: the red block grows from the left, with its blue edge at the front.
    const cover = q * 2;
    const front = cover * 100;

    word.text.style.clipPath = 'inset(0% 100% 0% 0%)';
    word.block.style.left = '0%';
    word.block.style.width = `${front}%`;
    word.edge.style.left = `${front}%`;
    return;
  }

  // Reveal: the remaining block wipes right while clip-path exposes the text.
  const reveal = (q - 0.5) * 2;
  const boundary = reveal * 100;

  word.text.style.clipPath = `inset(0% ${100 - boundary}% 0% 0%)`;
  word.block.style.left = `${boundary}%`;
  word.block.style.width = `${100 - boundary}%`;
  word.edge.style.left = `${boundary}%`;
}

/** Deterministically paints the entire scene; scroll position is the only time source. */
function render(progress: number): void {
  const p = clamp01(progress);
  const q = clamp01((p - SWEEP_START) / (SWEEP_END - SWEEP_START));

  if (circle) {
    const fill = smoothstep(clamp01((q - FILL_START) / (1 - FILL_START)));
    const settleScale = 1 + 0.06 * Math.sin(Math.PI * fill);

    paintDisc(
      circle,
      easeInOutCubic(q),
      settleScale,
      1,
      `rgba(${TEAL[0]}, ${TEAL[1]}, ${TEAL[2]}, ${fill.toFixed(4)})`,
      mixedBorderColor(fill),
    );
  }

  const ghostDenominator = Math.max(1, ghosts.length - 1);

  ghosts.forEach((ghost, index) => {
    const sample = index / ghostDenominator;
    const visible = q > 0 && sample <= q;
    const strength = sample;

    paintDisc(
      ghost,
      easeInOutCubic(sample),
      0.68 + 0.22 * strength,
      visible ? 0.055 + 0.3 * Math.pow(strength, 0.7) : 0,
      GHOST_BACKGROUND,
      GHOST_BORDER,
    );
  });

  // A 30% window per word, with the stagger derived so the sixth ends at 0.80.
  const wordRange = WORD_END - WORD_START;
  const wordDuration = words.length > 1 ? wordRange * 0.3 : wordRange;
  const wordStagger = words.length > 1
    ? (wordRange - wordDuration) / (words.length - 1)
    : 0;

  words.forEach((word, index) => {
    const start = WORD_START + index * wordStagger;
    renderWord(word, (p - start) / wordDuration);
  });
}

function refreshRefs(): void {
  const root = document.querySelector<HTMLElement>(
    '.ref-scene[data-scene="easing"]',
  );

  if (!root) {
    circle = null;
    ghosts = [];
    words = [];
    return;
  }

  circle = root.querySelector<HTMLElement>('.ref-easing__circle');
  ghosts = Array.from(
    root.querySelectorAll<HTMLElement>('.ref-easing__ghost'),
  );

  const nextWords: WordParts[] = [];
  root.querySelectorAll<HTMLElement>('.ref-word').forEach((word) => {
    const text = word.querySelector<HTMLElement>('.ref-word__text');
    const block = word.querySelector<HTMLElement>('.ref-word__block');
    const edge = word.querySelector<HTMLElement>('.ref-word__edge');

    if (text && block && edge) {
      nextWords.push({ text, block, edge });
    }
  });
  words = nextWords;
}

function renderCurrentProgress(): void {
  render(motionPreference.matches ? 1 : currentProgress);
}

function init(): void {
  refreshRefs();
  // Reset to 0 on astro:before-swap; on astro:page-load engine mount pushes
  // restored progress before init runs, then render at currentProgress.
  renderCurrentProgress();
}

init();
document.addEventListener('astro:page-load', init);
document.addEventListener('astro:before-swap', () => { currentProgress = 0; });
window.addEventListener('resize', renderCurrentProgress, { passive: true });
motionPreference.addEventListener('change', renderCurrentProgress);

registerScene({
  id: 'easing',
  onProgress(p) {
    // Clamp on entry like every sibling scene, so the stored progress
    // replayed on resize / motion-preference change is always in [0, 1]
    // (and never NaN), not only the value render() derives from it.
    currentProgress = clamp01(p);
    renderCurrentProgress();
  },
});