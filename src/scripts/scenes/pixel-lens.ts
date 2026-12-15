import { registerScene } from '../reference-engine';

const TAU = Math.PI * 2;
const LENS_GREEN = '#22ff66';
const CELL_SIZE = 26;
const SUB_PIXEL_WIDTH = 7.5;
const SUB_PIXEL_PITCH = 8.5;
const SUB_PIXEL_INSET = 0.75;
const COORDINATE_FONT =
  '10px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

// Refs are refreshed on every astro:page-load: view transitions replace the
// DOM, so module-level captures would go stale when returning home.
let scene: HTMLElement | null = null;
let canvas: HTMLCanvasElement | null = null;
let context: CanvasRenderingContext2D | null = null;

function refreshRefs(): void {
  scene = document.querySelector<HTMLElement>(
    '.ref-scene[data-scene="pixel-lens"]',
  );
  canvas =
    scene?.querySelector<HTMLCanvasElement>('canvas.ref-pixel-canvas') ?? null;
  context = canvas?.getContext('2d', { alpha: true }) ?? null;
}
const reducedMotionQuery = window.matchMedia(
  '(prefers-reduced-motion: reduce)',
);

// Detached canvases retain the static screen pattern and lens shading.
const stripeCanvas = document.createElement('canvas');
const stripeContext = stripeCanvas.getContext('2d');
const shadeCanvas = document.createElement('canvas');
const shadeContext = shadeCanvas.getContext('2d');

let sceneWidth = 0;
let sceneHeight = 0;
let pixelRatio = 1;
let lensRadius = 0;
let currentProgress = 0;
let sizeInitialized = false;
let resizeObserver: ResizeObserver | null = null;

function renderStripePattern(): void {
  if (!stripeContext || sceneWidth <= 0 || sceneHeight <= 0) {
    return;
  }

  stripeCanvas.width = Math.max(
    1,
    Math.round(sceneWidth * pixelRatio),
  );
  stripeCanvas.height = Math.max(
    1,
    Math.round(sceneHeight * pixelRatio),
  );

  stripeContext.setTransform(
    pixelRatio,
    0,
    0,
    pixelRatio,
    0,
    0,
  );
  stripeContext.clearRect(0, 0, sceneWidth, sceneHeight);

  // The gaps remain almost black, making each RGB triad read as one pixel.
  stripeContext.fillStyle = '#010302';
  stripeContext.fillRect(0, 0, sceneWidth, sceneHeight);

  for (let x = 0; x < sceneWidth; x += CELL_SIZE) {
    stripeContext.fillStyle = '#ff304c';
    stripeContext.fillRect(
      x + SUB_PIXEL_INSET,
      0,
      SUB_PIXEL_WIDTH,
      sceneHeight,
    );

    stripeContext.fillStyle = '#25f76c';
    stripeContext.fillRect(
      x + SUB_PIXEL_INSET + SUB_PIXEL_PITCH,
      0,
      SUB_PIXEL_WIDTH,
      sceneHeight,
    );

    stripeContext.fillStyle = '#357fff';
    stripeContext.fillRect(
      x + SUB_PIXEL_INSET + SUB_PIXEL_PITCH * 2,
      0,
      SUB_PIXEL_WIDTH,
      sceneHeight,
    );
  }

  // Horizontal separators turn the continuous stripes into sub-pixel blocks.
  stripeContext.fillStyle = 'rgba(0, 0, 0, 0.88)';
  for (let y = 0; y < sceneHeight; y += CELL_SIZE) {
    stripeContext.fillRect(0, y, sceneWidth, 1);
    stripeContext.fillRect(0, y + CELL_SIZE - 1, sceneWidth, 1);
  }

  // A restrained top-edge glint gives the enlarged blocks some physical depth.
  stripeContext.fillStyle = 'rgba(255, 255, 255, 0.055)';
  for (let y = 1; y < sceneHeight; y += CELL_SIZE) {
    stripeContext.fillRect(0, y, sceneWidth, 1);
  }
}

function renderLensShade(): void {
  if (!shadeContext || lensRadius <= 0) {
    return;
  }

  const diameter = lensRadius * 2;
  const physicalSize = Math.max(
    1,
    Math.ceil(diameter * pixelRatio),
  );

  shadeCanvas.width = physicalSize;
  shadeCanvas.height = physicalSize;

  shadeContext.setTransform(
    pixelRatio,
    0,
    0,
    pixelRatio,
    0,
    0,
  );
  shadeContext.clearRect(0, 0, diameter, diameter);

  // Transparent through most of the glass, then darker toward the rim.
  const falloff = shadeContext.createRadialGradient(
    lensRadius,
    lensRadius,
    lensRadius * 0.58,
    lensRadius,
    lensRadius,
    lensRadius,
  );
  falloff.addColorStop(0, 'rgba(0, 0, 0, 0)');
  falloff.addColorStop(0.76, 'rgba(0, 0, 0, 0)');
  falloff.addColorStop(0.9, 'rgba(0, 0, 0, 0.08)');
  falloff.addColorStop(0.97, 'rgba(0, 0, 0, 0.23)');
  falloff.addColorStop(1, 'rgba(0, 0, 0, 0.5)');

  shadeContext.fillStyle = falloff;
  shadeContext.fillRect(0, 0, diameter, diameter);
}

function resizeCanvas(): void {
  if (!scene || !canvas || !context) {
    return;
  }

  const nextWidth = scene.clientWidth;
  const nextHeight = scene.clientHeight;
  const nextPixelRatio = Math.max(
    1,
    Math.min(window.devicePixelRatio || 1, 2),
  );

  if (
    sizeInitialized &&
    nextWidth === sceneWidth &&
    nextHeight === sceneHeight &&
    nextPixelRatio === pixelRatio
  ) {
    return;
  }

  sizeInitialized = true;
  sceneWidth = nextWidth;
  sceneHeight = nextHeight;
  pixelRatio = nextPixelRatio;

  canvas.width = Math.max(1, Math.round(sceneWidth * pixelRatio));
  canvas.height = Math.max(1, Math.round(sceneHeight * pixelRatio));
  context.imageSmoothingEnabled = true;

  // Equivalent to 62vmin for the full-bleed scene.
  lensRadius = Math.min(sceneWidth, sceneHeight) * 0.31;

  if (sceneWidth <= 0 || sceneHeight <= 0) {
    lensRadius = 0;
    return;
  }

  renderStripePattern();
  renderLensShade();
}

function draw(progress: number): void {
  const p = Number.isFinite(progress)
    ? Math.min(1, Math.max(0, progress))
    : 0;

  currentProgress = p;

  if (
    !canvas ||
    !context ||
    !stripeContext ||
    !shadeContext ||
    sceneWidth <= 0 ||
    sceneHeight <= 0 ||
    lensRadius <= 0
  ) {
    return;
  }

  const overshoot = lensRadius * 0.38;
  const startX = -overshoot;
  const startY = -overshoot;
  const endX = sceneWidth + overshoot;
  const endY = sceneHeight + overshoot;

  // Symmetric endpoints guarantee an exact scene-center composition at p=0.5.
  const centerX = startX + (endX - startX) * p;
  const centerY = startY + (endY - startY) * p;
  const lensDiameter = lensRadius * 2;

  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  context.globalAlpha = 1;
  context.globalCompositeOperation = 'source-over';

  context.save();
  context.beginPath();
  context.arc(centerX, centerY, lensRadius, 0, TAU);
  context.clip();

  // Destination coordinates never include the lens position: the simulated
  // screen remains stationary while the circular viewing window travels.
  context.drawImage(
    stripeCanvas,
    0,
    0,
    stripeCanvas.width,
    stripeCanvas.height,
    0,
    0,
    sceneWidth,
    sceneHeight,
  );

  context.drawImage(
    shadeCanvas,
    centerX - lensRadius,
    centerY - lensRadius,
    lensDiameter,
    lensDiameter,
  );
  context.restore();

  // A short inner arc suggests reflected light on the glass surface.
  if (lensRadius > 5) {
    context.strokeStyle = 'rgba(226, 255, 237, 0.24)';
    context.lineWidth = 1.2;
    context.beginPath();
    context.arc(
      centerX,
      centerY,
      lensRadius - 4,
      Math.PI * 1.1,
      Math.PI * 1.55,
    );
    context.stroke();
  }

  context.strokeStyle = LENS_GREEN;
  context.lineWidth = 2;
  context.beginPath();
  context.arc(centerX, centerY, lensRadius, 0, TAU);
  context.stroke();

  // Four separated ticks keep the center readable without a full crosshair.
  const tickGap = 4;
  const tickLength = 11;
  context.strokeStyle = 'rgba(34, 255, 102, 0.46)';
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(centerX - tickGap - tickLength, centerY);
  context.lineTo(centerX - tickGap, centerY);
  context.moveTo(centerX + tickGap, centerY);
  context.lineTo(centerX + tickGap + tickLength, centerY);
  context.moveTo(centerX, centerY - tickGap - tickLength);
  context.lineTo(centerX, centerY - tickGap);
  context.moveTo(centerX, centerY + tickGap);
  context.lineTo(centerX, centerY + tickGap + tickLength);
  context.stroke();

  const coordinates =
    'X ' + Math.round(centerX) + '  Y ' + Math.round(centerY);
  const readoutX = centerX - lensRadius * 0.58;
  const readoutY = centerY + lensRadius * 0.72;

  context.font = COORDINATE_FONT;
  context.textAlign = 'left';
  context.textBaseline = 'middle';
  context.fillStyle = 'rgba(34, 255, 102, 0.86)';
  context.fillText(coordinates, readoutX, readoutY);
}

function renderCurrent(): void {
  // Like every sibling scene: reduced motion overrides the rendered frame
  // (centered lens) without discarding the scroll progress, so same-page
  // motion-preference flips resume where the scene was instead of snapping
  // the lens back to the start. astro:before-swap resets currentProgress to
  // 0 before navigation; if returning with restored scroll, engine mount
  // updates currentProgress prior to initPixelLens on astro:page-load.
  // draw() records what it rendered, so restore the stored progress after a
  // reduced-motion frame.
  const progress = currentProgress;
  draw(reducedMotionQuery.matches ? 0.5 : progress);
  currentProgress = progress;
}

function handleResize(): void {
  resizeCanvas();
  renderCurrent();
}

function initPixelLens(): void {
  refreshRefs();
  // Disconnect before the early return: navigating away from the homepage
  // must not leave the observer attached to the detached scene element.
  resizeObserver?.disconnect();
  resizeObserver = null;
  if (!scene || !canvas || !context) return;
  sizeInitialized = false;
  resizeCanvas();
  renderCurrent();

  resizeObserver = new ResizeObserver(handleResize);
  resizeObserver.observe(scene);
}

initPixelLens();
document.addEventListener('astro:page-load', initPixelLens);
document.addEventListener('astro:before-swap', () => { currentProgress = 0; });
// Also catch DPR-only changes that may not alter the scene's content box.
window.addEventListener('resize', handleResize, { passive: true });
reducedMotionQuery.addEventListener('change', renderCurrent);

registerScene({
  id: 'pixel-lens',
  onProgress(p) {
    // Like every sibling scene: store progress, then render through
    // renderCurrent() so a reduced-motion flip mid-scrub keeps the
    // centered frame instead of draw(p) overwriting it.
    currentProgress = Number.isFinite(p)
      ? Math.min(1, Math.max(0, p))
      : 0;
    renderCurrent();
  },
});