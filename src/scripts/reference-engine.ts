import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

export type ScenePlugin = {
  id: string;
  onProgress?: (p: number) => void;
  onEnter?: () => void;
  onLeave?: () => void;
};

const scenePlugins = new Map<string, ScenePlugin>();
const pluginRegistrationListeners = new Set<(plugin: ScenePlugin) => void>();
// Roots that already performed the initial #work anchor landing. A motion-
// preference flip remounts the engine on the SAME root while the hash may
// still read #work long after the visitor scrolled away — re-landing then
// yanks the viewport back and steals focus mid-read. A fresh arrival home
// is a new root element, so it still lands.
const workLandedRoots = new WeakSet<HTMLElement>();
const noop = (): void => {};

/**
 * Registers a scene implementation. The returned function restores any plugin
 * that previously occupied the same scene id.
 */
export function registerScene(plugin: ScenePlugin): () => void {
  const previous = scenePlugins.get(plugin.id);
  scenePlugins.set(plugin.id, plugin);

  for (const listener of pluginRegistrationListeners) {
    listener(plugin);
  }

  let registered = true;

  return (): void => {
    if (!registered) return;
    registered = false;

    if (scenePlugins.get(plugin.id) !== plugin) return;

    if (previous) {
      scenePlugins.set(plugin.id, previous);
    } else {
      scenePlugins.delete(plugin.id);
    }
  };
}

export function initReferenceEngine(): () => void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return noop;
  }

  const root = document.querySelector<HTMLElement>('.ref-home');
  if (!root) return noop;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  if (reducedMotion.matches) {
    root.classList.add('ref-static');

    return (): void => {
      root.classList.remove('ref-static');
    };
  }

  gsap.registerPlugin(ScrollTrigger);

  const nav = root.querySelector<HTMLElement>('.ref-nav');
  const hero = root.querySelector<HTMLElement>('.ref-hero');
  const title = root.querySelector<HTMLElement>('.ref-hero__title');
  const heroLines = Array.from(
    root.querySelectorAll<HTMLElement>('.ref-hero__line'),
  );
  const heroRules = Array.from(
    root.querySelectorAll<HTMLElement>('.ref-hero__line-rule'),
  );
  const act = root.querySelector<HTMLElement>('.ref-act');
  const stage = root.querySelector<HTMLElement>('.ref-act__stage');
  const scenes = act
    ? Array.from(act.querySelectorAll<HTMLElement>('.ref-scene'))
    : [];
  const statements = scenes.map((scene) =>
    scene.querySelector<HTMLElement>('.ref-scene__statement'),
  );
  const statementElements = statements.filter(
    (statement): statement is HTMLElement => statement !== null,
  );
  const sceneIds = scenes.map((scene) => scene.dataset.scene ?? '');

  const createdTriggers: ScrollTrigger[] = [];
  const cleanupTasks: Array<() => void> = [];

  // Canonical Lenis/ScrollTrigger integration: GSAP owns the animation frame.
  const lenis = new Lenis({
    autoRaf: false,
    lerp: 0.1,
    smoothWheel: true,
  });

  lenis.on('scroll', ScrollTrigger.update);

  const tick = (time: number): void => {
    lenis.raf(time * 1000);
  };

  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);

  cleanupTasks.push(() => {
    gsap.ticker.remove(tick);
    lenis.off('scroll', ScrollTrigger.update);
    lenis.destroy();
  });

  const workLinks = Array.from(
    root.querySelectorAll<HTMLAnchorElement>('a[href="#work"]'),
  );

  const handleWorkClick = (event: Event): void => {
    event.preventDefault();
    lenis.scrollTo('#work', {
      duration: 1.2,
      offset: 0,
      // Move keyboard/screen-reader focus with the visual scroll.
      onComplete: (): void => {
        root
          .querySelector<HTMLElement>('.ref-work__title')
          ?.focus({ preventScroll: true });
      },
    });
  };

  for (const link of workLinks) {
    link.addEventListener('click', handleWorkClick);
  }

  cleanupTasks.push(() => {
    for (const link of workLinks) {
      link.removeEventListener('click', handleWorkClick);
    }
  });

  // Initial hidden states exist only while JavaScript is running.
  if (nav) {
    gsap.set(nav, { autoAlpha: 0, y: 16 });
  }

  if (heroLines.length > 0) {
    gsap.set(heroLines, { autoAlpha: 0, y: 34 });
  }

  if (heroRules.length > 0) {
    gsap.set(heroRules, {
      scaleX: 0,
      transformOrigin: '50% 50%',
    });
  }

  if (title) {
    gsap.set(title, {
      filter: 'blur(0px)',
      transformOrigin: '50% 50%',
    });
  }

  const intro = gsap.timeline({
    defaults: {
      ease: 'power3.out',
    },
  });

  if (nav) {
    intro.to(
      nav,
      {
        autoAlpha: 1,
        y: 0,
        duration: 0.55,
      },
      0,
    );
  }

  if (heroLines.length > 0) {
    intro.to(
      heroLines,
      {
        autoAlpha: 1,
        y: 0,
        duration: 0.72,
        stagger: {
          amount: 0.18,
        },
      },
      0.12,
    );
  }

  if (heroRules.length > 0) {
    intro.to(
      heroRules,
      {
        scaleX: 1,
        duration: 0.62,
        stagger: {
          amount: 0.16,
        },
      },
      0.28,
    );
  }

  cleanupTasks.push(() => intro.kill());

  // The complete hero collapses toward its headline as it leaves the viewport.
  let heroExit: gsap.core.Timeline | undefined;

  if (hero && title) {
    heroExit = gsap.timeline({
      scrollTrigger: {
        trigger: hero,
        start: 'top top',
        end: 'bottom top',
        scrub: true,
        invalidateOnRefresh: true,
      },
    });

    heroExit.to(
      title,
      {
        scale: 0.55,
        yPercent: -30,
        opacity: 0,
        filter: 'blur(6px)',
        duration: 1,
        ease: 'none',
      },
      0,
    );

    if (heroRules.length > 0) {
      // Layout center within the hero, from offsetTop/offsetHeight only.
      // getBoundingClientRect() would include this tween's own transforms,
      // so a refresh (resize, orientation, late font load) while the exit
      // is part-scrubbed would measure already-moved elements and shrink
      // the converge delta a little more on every refresh.
      const layoutCenter = (element: HTMLElement): number => {
        let top = 0;
        let node: HTMLElement | null = element;

        while (node && node !== hero) {
          top += node.offsetTop;
          node = node.offsetParent as HTMLElement | null;
        }

        return top + element.offsetHeight / 2;
      };

      heroExit.to(
        heroRules,
        {
          scaleX: 0.04,
          y: (_index: number, target: HTMLElement): number =>
            layoutCenter(title) - layoutCenter(target),
          opacity: 0,
          duration: 1,
          ease: 'none',
        },
        0,
      );
    }

    if (heroExit.scrollTrigger) {
      createdTriggers.push(heroExit.scrollTrigger);
    }

    cleanupTasks.push(() => heroExit?.kill());
  }

  const SEGMENT_DURATION = 1;
  const SCENE_INSET = 0.25;
  const BACKGROUND_KEYFRAMES = [
    '#000000',
    '#0a0a0a',
    '#161616',
    '#2a2a2a',
    '#ffffff',
  ] as const;

  let masterTimeline: gsap.core.Timeline | null = null;
  let activeSceneIndex = -1;
  let activeScenePlugin: ScenePlugin | undefined;
  const latestSceneProgress = scenes.map(() => 0);

  const pluginForScene = (index: number): ScenePlugin | undefined => {
    const id = sceneIds[index];
    return id ? scenePlugins.get(id) : undefined;
  };

  const leaveActiveScene = (): void => {
    activeScenePlugin?.onLeave?.();
    activeScenePlugin = undefined;
    activeSceneIndex = -1;
  };

  const synchronizeActivePlugin = (index: number): void => {
    const registeredPlugin = pluginForScene(index);

    if (registeredPlugin === activeScenePlugin) return;

    activeScenePlugin?.onLeave?.();
    activeScenePlugin = registeredPlugin;
    activeScenePlugin?.onEnter?.();
  };

  const enterScene = (index: number): void => {
    if (activeSceneIndex !== index) {
      leaveActiveScene();
      activeSceneIndex = index;
      activeScenePlugin = pluginForScene(index);
      activeScenePlugin?.onEnter?.();
      return;
    }

    // Also covers a plugin being replaced while its scene is active.
    synchronizeActivePlugin(index);
  };

  const updateSceneProgress = (index: number, progress: number): void => {
    latestSceneProgress[index] = progress;

    const timeline = masterTimeline;
    if (!timeline) return;

    const trigger = timeline.scrollTrigger;

    // Scrubbing can continue briefly after the pin has been left. Do not let
    // that trailing motion reactivate a scene plugin outside the act.
    if (trigger && !trigger.isActive) {
      if (activeSceneIndex === index) {
        leaveActiveScene();
      }
      return;
    }

    const time = timeline.time();
    const start = index * SEGMENT_DURATION;
    const end = start + SEGMENT_DURATION;
    const clampedProgress = gsap.utils.clamp(0, 1, progress);

    if (time >= start && time < end) {
      enterScene(index);
      activeScenePlugin?.onProgress?.(clampedProgress);
      return;
    }

    if (activeSceneIndex === index) {
      activeScenePlugin?.onProgress?.(time <= start ? 0 : 1);
      leaveActiveScene();
    }
  };

  const handlePluginRegistration = (plugin: ScenePlugin): void => {
    const index = activeSceneIndex;
    if (index < 0 || sceneIds[index] !== plugin.id) return;

    if (activeScenePlugin !== plugin) {
      activeScenePlugin?.onLeave?.();
      activeScenePlugin = plugin;
      plugin.onEnter?.();
    }

    plugin.onProgress?.(
      gsap.utils.clamp(0, 1, latestSceneProgress[index] ?? 0),
    );
  };

  pluginRegistrationListeners.add(handlePluginRegistration);
  cleanupTasks.push(() => {
    pluginRegistrationListeners.delete(handlePluginRegistration);
    leaveActiveScene();
  });

  if (act && stage && scenes.length > 0) {
    const sceneCount = scenes.length;

    gsap.set(stage, { backgroundColor: BACKGROUND_KEYFRAMES[0] });
    gsap.set(scenes, { autoAlpha: 0 });

    if (statementElements.length > 0) {
      gsap.set(statementElements, {
        autoAlpha: 0,
        y: 32,
      });
    }

    // The first statement is already readable when the pin begins.
    gsap.set(scenes[0]!, { autoAlpha: 1 });

    const firstStatement = statements[0];
    if (firstStatement) {
      gsap.set(firstStatement, {
        autoAlpha: 1,
        y: 0,
      });
    }

    masterTimeline = gsap.timeline({
      scrollTrigger: {
        trigger: act,
        pin: stage,
        start: 'top top',
        end: '+=' + sceneCount * 100 + '%',
        scrub: 0.5,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        onLeave: leaveActiveScene,
        onLeaveBack: leaveActiveScene,
      },
    });

    const master = masterTimeline;

    const backgroundForScene = (index: number): string => {
      if (sceneCount <= 1) {
        return BACKGROUND_KEYFRAMES[BACKGROUND_KEYFRAMES.length - 1] ?? '#000000';
      }

      const palettePosition =
        (index / (sceneCount - 1)) *
        (BACKGROUND_KEYFRAMES.length - 1);
      const paletteIndex = Math.round(palettePosition);

      return (
        BACKGROUND_KEYFRAMES[paletteIndex] ??
        BACKGROUND_KEYFRAMES[BACKGROUND_KEYFRAMES.length - 1] ??
        '#000000'
      );
    };

    scenes.forEach((scene, index) => {
      const statement = statements[index];
      const start = index * SEGMENT_DURATION;
      const end = start + SEGMENT_DURATION;
      const statementInDuration = SEGMENT_DURATION * SCENE_INSET;
      const statementOutStart = end - statementInDuration;

      if (index > 0) {
        master.set(scenes[index - 1]!, { autoAlpha: 0 }, start);
        master.set(scene, { autoAlpha: 1 }, start);

        if (statement) {
          master.set(
            statement,
            {
              autoAlpha: 0,
              y: 32,
            },
            start,
          );

          master.to(
            statement,
            {
              autoAlpha: 1,
              y: 0,
              duration: statementInDuration,
              ease: 'power2.out',
            },
            start,
          );
        }
      }

      if (statement) {
        master.to(
          statement,
          {
            autoAlpha: 0,
            y: -24,
            duration: statementInDuration,
            ease: 'power2.in',
          },
          statementOutStart,
        );
      }

      // A linear proxy is the authoritative local 0..1 scene progress.
      const proxy = { p: 0 };

      master.to(
        proxy,
        {
          p: 1,
          duration: SEGMENT_DURATION,
          ease: 'none',
          onUpdate: (): void => {
            updateSceneProgress(index, proxy.p);
          },
        },
        start,
      );

      if (index === sceneCount - 1) {
        master.set(scene, { autoAlpha: 0 }, end);
      }
    });

    // Each morph starts at a scene boundary. With five scenes this hits every
    // palette entry exactly; other scene counts are distributed across it.
    if (sceneCount === 1) {
      master.to(
        stage,
        {
          backgroundColor: BACKGROUND_KEYFRAMES[
            BACKGROUND_KEYFRAMES.length - 1
          ],
          duration: SEGMENT_DURATION * SCENE_INSET,
          ease: 'none',
        },
        0,
      );
    } else {
      for (let index = 1; index < sceneCount; index += 1) {
        master.to(
          stage,
          {
            backgroundColor: backgroundForScene(index),
            duration: SEGMENT_DURATION * SCENE_INSET,
            ease: 'none',
          },
          index * SEGMENT_DURATION,
        );
      }
    }

    // The finale changes its own foreground, so no plugin or extra CSS is
    // required to maintain black-on-white contrast.
    const finaleStatement = statements[sceneCount - 1];
    if (finaleStatement) {
      master.to(
        finaleStatement,
        {
          color: '#000000',
          duration: SEGMENT_DURATION * SCENE_INSET,
          ease: 'none',
        },
        (sceneCount - 1) * SEGMENT_DURATION,
      );
    }

    if (master.scrollTrigger) {
      createdTriggers.push(master.scrollTrigger);
    }

    cleanupTasks.push(() => master.kill());
  }

  // ScrollTrigger handles its own resize invalidation; these queued refreshes
  // also account for late-loading fonts/images and explicit viewport changes.
  let refreshFrame = 0;

  const queueRefresh = (): void => {
    if (refreshFrame !== 0) {
      window.cancelAnimationFrame(refreshFrame);
    }

    refreshFrame = window.requestAnimationFrame(() => {
      refreshFrame = 0;
      ScrollTrigger.refresh();
    });
  };

  window.addEventListener('resize', queueRefresh);

  if (document.readyState === 'complete') {
    queueRefresh();
  } else {
    window.addEventListener('load', queueRefresh, { once: true });
  }

  queueRefresh();

  // Cross-page or direct arrival at /#work: the browser (or Astro's router)
  // jumps to the anchor before pinning adds its spacer, so the section
  // shifts away from the landing spot. Re-land deterministically once the
  // engine layout exists, with focus parity to the same-page Work click.
  let landingFrame = 0;
  if (window.location.hash === '#work' && !workLandedRoots.has(root)) {
    workLandedRoots.add(root);
    landingFrame = window.requestAnimationFrame(() => {
      landingFrame = 0;
      ScrollTrigger.refresh();
      lenis.scrollTo('#work', { immediate: true, force: true });
      root
        .querySelector<HTMLElement>('.ref-work__title')
        ?.focus({ preventScroll: true });
    });
    cleanupTasks.push(() => {
      if (landingFrame !== 0) {
        window.cancelAnimationFrame(landingFrame);
        landingFrame = 0;
      }
    });
  }

  cleanupTasks.push(() => {
    window.removeEventListener('resize', queueRefresh);
    window.removeEventListener('load', queueRefresh);

    if (refreshFrame !== 0) {
      window.cancelAnimationFrame(refreshFrame);
      refreshFrame = 0;
    }
  });

  let destroyed = false;

  return (): void => {
    if (destroyed) return;
    destroyed = true;

    for (const trigger of createdTriggers) {
      trigger.kill();
    }
    createdTriggers.length = 0;

    // Run in reverse order so event sources stop before styles are restored.
    for (let index = cleanupTasks.length - 1; index >= 0; index -= 1) {
      cleanupTasks[index]?.();
    }

    if (nav) {
      gsap.set(nav, {
        clearProps: 'opacity,visibility,transform',
      });
    }

    if (heroLines.length > 0) {
      gsap.set(heroLines, {
        clearProps: 'opacity,visibility,transform',
      });
    }

    if (heroRules.length > 0) {
      gsap.set(heroRules, {
        clearProps: 'opacity,transform,transformOrigin',
      });
    }

    if (title) {
      gsap.set(title, {
        clearProps: 'opacity,transform,transformOrigin,filter',
      });
    }

    if (scenes.length > 0) {
      gsap.set(scenes, {
        clearProps: 'opacity,visibility',
      });
    }

    if (statementElements.length > 0) {
      gsap.set(statementElements, {
        clearProps: 'opacity,visibility,transform,color',
      });
    }

    if (stage) {
      gsap.set(stage, {
        clearProps: 'backgroundColor',
      });
    }

    root.classList.remove('ref-static');
  };
}

// Astro lifecycle ownership. Repeated page-load events for the same root are
// ignored, while a swap always disposes the previous page's engine first.
let autoEngineCleanup: (() => void) | null = null;
let autoEngineRoot: HTMLElement | null = null;
let autoEngineReduced = false;

const destroyAutoEngine = (): void => {
  autoEngineCleanup?.();
  autoEngineCleanup = null;
  autoEngineRoot = null;
  autoEngineReduced = false;
};

const mountAutoEngine = (): void => {
  const root = document.querySelector<HTMLElement>('.ref-home');

  if (!root) {
    destroyAutoEngine();
    return;
  }

  const reducedNow = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches;

  // Same root normally means already mounted. The exception: the motion
  // preference flipped since mount, in either direction — remount so the
  // page matches the visitor's current setting instead of stranding the
  // old mode until reload. Flipping to reduce destroys the full engine
  // first (pin spacer removed, inline styles cleared, Lenis stopped)
  // and only then applies .ref-static, so the static layout never
  // fights the pin; scene modules hear the same media-query change and
  // render their reduced-motion state.
  if (
    autoEngineCleanup &&
    autoEngineRoot === root &&
    autoEngineReduced === reducedNow
  ) {
    return;
  }

  destroyAutoEngine();
  autoEngineRoot = root;
  autoEngineReduced = reducedNow;
  autoEngineCleanup = initReferenceEngine();
};

if (typeof document !== 'undefined') {
  document.addEventListener('astro:page-load', mountAutoEngine);
  // reference-boot dispatches this scoped event after its lazy import
  // resolves and on motion-preference flips, instead of a synthetic
  // astro:page-load that would re-run every scene/global page-load
  // handler. mountAutoEngine's same-root/same-motion guard makes a
  // redundant signal a no-op.
  document.addEventListener('ref:engine-mount', mountAutoEngine);
  document.addEventListener('astro:before-swap', destroyAutoEngine);
}