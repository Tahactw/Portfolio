// Boot loader for the reference homepage (Kimi-generated, hand-reviewed).
//
// The engine bundle (GSAP + ScrollTrigger + Lenis + scenes) is not needed
// for first paint: hero/nav render statically and initial hidden states
// are set by JS only. So load it at idle (800ms timeout) or on first user
// intent, whichever comes first — and never for reduced-motion visitors,
// who get the static stacked layout via .ref-static instead.
const intentEvents = ['scroll', 'touchstart', 'keydown', 'pointerdown'] as const;
const reduceMotionQuery = '(prefers-reduced-motion: reduce)';

let loadStarted = false;
let entryLoaded = false;
let mountEventDispatched = false;
let intentListenersAttached = false;
let motionQuery: MediaQueryList | null = null;
let cancelScheduledLoad: (() => void) | null = null;

function removeIntentListeners(): void {
  if (!intentListenersAttached) return;
  for (const event of intentEvents) {
    window.removeEventListener(event, onUserIntent);
  }
  intentListenersAttached = false;
}

function loadEntry(): void {
  if (loadStarted || entryLoaded) return;
  // A flip to reduced motion after the intent listeners were armed must
  // not let a scroll/tap/keypress download the engine bundle: the boot
  // contract is that reduced-motion visitors never fetch it. The motion
  // change handler also disarms the listeners; this guard covers any
  // intent event already queued when the preference flipped.
  if (window.matchMedia(reduceMotionQuery).matches) {
    removeIntentListeners();
    return;
  }
  loadStarted = true;
  removeIntentListeners();

  void import('./reference-entry')
    .then(() => {
      entryLoaded = true;
      // The engine subscribed too late for the original page-load event;
      // signal it directly so it mounts on the current page. A scoped
      // event, not a synthetic astro:page-load: scene modules already
      // init() at module evaluation, and replaying page-load re-ran
      // every scene init (pixel-lens re-allocating both offscreen
      // canvases) plus every global page-load handler on the page.
      if (!mountEventDispatched && document.querySelector('.ref-home')) {
        mountEventDispatched = true;
        document.dispatchEvent(new Event('ref:engine-mount'));
      }
    })
    .catch(() => {
      // Transient network failure or a stale hashed chunk after a deploy:
      // without this, loadStarted stays true and the homepage is stranded
      // without motion for the whole session. Reset and re-arm intent
      // listeners only (no idle retry, so a permanently missing chunk
      // cannot loop); the next scroll/tap/keypress retries the import,
      // and a later navigation retries via onPageLoad.
      loadStarted = false;
      if (
        document.querySelector('.ref-home') &&
        !window.matchMedia(reduceMotionQuery).matches
      ) {
        addIntentListeners();
      }
    });
}

function onUserIntent(): void {
  loadEntry();
}

function addIntentListeners(): void {
  if (intentListenersAttached) return;
  for (const event of intentEvents) {
    window.addEventListener(event, onUserIntent, { passive: true, once: true });
  }
  intentListenersAttached = true;
}

function scheduleLoad(): void {
  if (loadStarted || entryLoaded) return;
  // A return visit home re-runs onPageLoad -> scheduleLoad; cancel any
  // still-pending timers from the previous visit instead of stacking a
  // second idle/fallback pair alongside them.
  cancelScheduledLoad?.();
  cancelScheduledLoad = null;

  const run = (): void => {
    // Data Saver is an explicit "don't spend my data" signal: skip the
    // idle preload of the ~160KB engine bundle for those visitors. The
    // static hero/nav/work layout is fully usable without it, and a real
    // intent event (scroll/tap/keypress) still loads motion on demand —
    // only the speculative download is withheld.
    const saveData = (
      navigator as Navigator & { connection?: { saveData?: boolean } }
    ).connection?.saveData;
    if (
      !saveData &&
      document.querySelector('.ref-home') &&
      !window.matchMedia(reduceMotionQuery).matches
    ) {
      loadEntry();
    }
  };

  const idleWindow = window as unknown as {
    requestIdleCallback?: (
      callback: () => void,
      options?: { timeout: number },
    ) => number;
    cancelIdleCallback?: (handle: number) => void;
  };

  let settled = false;
  let fallbackId: number | undefined;
  let idleId: number | undefined;

  const clearTimers = (): void => {
    if (fallbackId !== undefined) {
      window.clearTimeout(fallbackId);
      fallbackId = undefined;
    }
    if (idleId !== undefined && idleWindow.cancelIdleCallback) {
      idleWindow.cancelIdleCallback(idleId);
      idleId = undefined;
    }
  };

  const finish = (): void => {
    if (settled) return;
    settled = true;
    cancelScheduledLoad = null;
    clearTimers();
    run();
  };

  // Let onBeforeSwap (and a repeat scheduleLoad) cancel this visit's
  // pending idle/fallback timers instead of leaving them to fire after
  // a ClientRouter swap away from home.
  cancelScheduledLoad = (): void => {
    if (settled) return;
    settled = true;
    clearTimers();
  };

  // Guard against environments where requestIdleCallback never fires by
  // pairing it with a once-only timeout ceiling while preserving all
  // saveData, home-page, and reduced-motion checks inside run().
  if (idleWindow.requestIdleCallback) {
    idleId = idleWindow.requestIdleCallback(finish, { timeout: 800 });
    fallbackId = window.setTimeout(finish, 1200);
  } else {
    fallbackId = window.setTimeout(finish, 0);
  }
}

function onMotionChange(event: MediaQueryListEvent): void {
  const home = document.querySelector('.ref-home');
  if (!home) return;

  if (event.matches) {
    if (entryLoaded) {
      // The engine is already running: signal it directly (the same
      // scoped event used for the flip back to full motion below) so
      // it tears down GSAP/Lenis/pinning and applies .ref-static
      // itself, in that order — adding the class here first would make
      // the static layout fight the still-mounted pin spacer.
      document.dispatchEvent(new Event('ref:engine-mount'));
    } else {
      home.classList.add('ref-static');
    }
    // Disarm the intent listeners too, matching onPageLoad's reduced
    // branch — otherwise the next scroll/tap would still load the
    // engine bundle for a now-reduced-motion visitor.
    removeIntentListeners();
    return;
  }

  home.classList.remove('ref-static');
  if (entryLoaded) {
    // The bundle is already here but the engine mounted in
    // reduced-motion mode (flip during the lazy import, or arriving
    // home with reduce on): loadEntry() would early-return and strand
    // the static layout. Signal the engine directly — the same scoped
    // event loadEntry dispatches after import — so it remounts in
    // full mode now that motion is allowed.
    document.dispatchEvent(new Event('ref:engine-mount'));
  } else {
    loadEntry();
  }
}

function getMotionQuery(): MediaQueryList {
  if (!motionQuery) {
    motionQuery = window.matchMedia(reduceMotionQuery);
    motionQuery.addEventListener('change', onMotionChange);
  }
  return motionQuery;
}

function onPageLoad(): void {
  const home = document.querySelector('.ref-home');
  if (!home) return;

  if (getMotionQuery().matches) {
    // With the bundle loaded, the engine owns .ref-static (it applies
    // the class only after tearing down any pin); adding it here first
    // would let the static layout fight the pin spacer during teardown.
    if (!entryLoaded) home.classList.add('ref-static');
    removeIntentListeners();
    return;
  }

  if (loadStarted || entryLoaded) return;
  addIntentListeners();
  scheduleLoad();
}

function onBeforeSwap(): void {
  removeIntentListeners();
  cancelScheduledLoad?.();
  cancelScheduledLoad = null;
  // Module state persists; the engine performs its own swap cleanup.
}

document.addEventListener('astro:page-load', onPageLoad);
document.addEventListener('astro:before-swap', onBeforeSwap);
