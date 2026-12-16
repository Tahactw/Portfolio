/**
 * Wires the lazy media blocks that ProjectArticle renders. Used by both the
 * public project page and the admin preview, so behaviour is identical.
 *
 * 3D models load only on request — the viewer (~300 KB) is a separate chunk
 * that never touches pages without models, and never loads before a tap.
 */

export function wireModelViewers(root: ParentNode = document): void {
  // Admin preview re-renders on every keystroke and re-runs this wiring,
  // but a loaded viewer's host is already [data-wired] and its children
  // were replaced outside React — a label/poster edit after power-on
  // would leave the mounted viewer with the old alt/poster. (A src edit
  // remounts the host via its React key, so only these need syncing.)
  // On the public page dataset never changes, so this is a no-op there.
  for (const host of root.querySelectorAll<HTMLElement>('[data-model-host][data-wired]')) {
    const mv = host.querySelector('model-viewer');
    if (!mv) continue;
    const alt = host.dataset.alt?.trim() || '3D model';
    if (mv.getAttribute('alt') !== alt) mv.setAttribute('alt', alt);
    const poster = host.dataset.poster ?? '';
    if (poster && mv.getAttribute('poster') !== poster) mv.setAttribute('poster', poster);
    if (!poster && mv.hasAttribute('poster')) mv.removeAttribute('poster');
  }
  const hosts = root.querySelectorAll<HTMLElement>('[data-model-host]:not([data-wired])');
  for (const host of hosts) {
    host.dataset.wired = '1';
    const btn = host.querySelector<HTMLButtonElement>('[data-load-model]');
    if (!btn) continue;
    btn.addEventListener('click', async () => {
      // Parity with wireVideos below: build-time validation requires a
      // non-blank src, but the admin preview can render an unsaved/blank
      // one — never import the ~300 KB viewer just to point it at an
      // empty src and strand a blank slot.
      if (!(host.dataset.src ?? '').trim()) {
        btn.textContent = "This model isn't available yet";
        return;
      }
      btn.disabled = true;
      btn.textContent = 'Loading viewer…';
      // The viewer chunk takes a moment; if the visitor navigates away
      // (ClientRouter swap) while it loads, the continuation below must
      // not mutate the detached host or steal focus from the new page.
      let aborted = false;
      const onSwap = () => {
        aborted = true;
      };
      document.addEventListener('astro:before-swap', onSwap, { once: true });
      try {
        await import('@google/model-viewer');
        if (aborted || !host.isConnected) return;
        const mv = document.createElement('model-viewer');
        mv.setAttribute('src', host.dataset.src ?? '');
        // ?? only falls back when the attribute is absent; the admin
        // preview renders a partially filled model row with data-alt=""
        // (label still blank), which would leave the viewer unnamed.
        mv.setAttribute('alt', host.dataset.alt?.trim() || '3D model');
        // the viewer frames the model from its bounding box, so wrongly
        // scaled or off-origin exports still land centred in the slot
        mv.setAttribute('camera-controls', '');
        mv.setAttribute('touch-action', 'pan-y');
        mv.setAttribute('shadow-intensity', '0.6');
        mv.setAttribute('exposure', '0.9');
        mv.setAttribute('interaction-prompt', 'none');
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
          // procedural idle: a supplied model is never left frozen
          mv.setAttribute('auto-rotate', '');
          mv.setAttribute('rotation-per-second', '7deg');
          mv.setAttribute('auto-rotate-delay', '1500');
        }
        if (host.dataset.poster) mv.setAttribute('poster', host.dataset.poster);
        mv.className = 'model-viewer-el';
        // camera-controls makes this an interactive widget (arrow-key
        // orbit), so it must stay in the tab order: tabindex="-1" let the
        // focus() below land once, but a keyboard visitor who tabbed past
        // the viewer could never Shift+Tab back into it. The detail
        // stylesheet already gives [tabindex]:focus-visible a ring.
        mv.setAttribute('tabindex', '0');
        // A model that fails to load (missing/corrupt file) fires 'error'
        // on the viewer; without this the poster, label and button are
        // already replaced, leaving a blank slot with no way back — the
        // import failure below retries, so the load failure must too.
        // Keep the original children so they can be restored as-is; the
        // button keeps its listener, so powering on again just works.
        const original = [...host.childNodes];
        mv.addEventListener(
          'error',
          () => {
            if (!host.contains(mv)) return;
            host.replaceChildren(...original);
            btn.disabled = false;
            btn.textContent = 'The model failed to load — tap to power on again';
            btn.focus({ preventScroll: true });
          },
          { once: true },
        );
        host.replaceChildren(mv);
        // The clicked button is gone; land keyboard/SR focus on the viewer.
        mv.focus({ preventScroll: true });
      } catch {
        if (aborted || !host.isConnected) return;
        btn.disabled = false;
        btn.textContent = 'The viewer failed to load — tap to power on again';
        // Disabling the clicked button dropped keyboard/SR focus to
        // <body>; the model-load error path above restores it, so the
        // import-failure path must too.
        btn.focus({ preventScroll: true });
      } finally {
        document.removeEventListener('astro:before-swap', onSwap);
      }
    });
  }
}

export function wireVideos(root: ParentNode = document): void {
  // Parity with wireModelViewers above: a label edit after play in the
  // admin preview must reach the mounted iframe's title (its accessible
  // name); an id/provider edit remounts the host via its React key.
  for (const host of root.querySelectorAll<HTMLElement>('[data-video-host][data-wired]')) {
    const iframe = host.querySelector<HTMLIFrameElement>('iframe.video-iframe');
    if (!iframe) continue;
    const title = host.dataset.label?.trim() || 'Video';
    if (iframe.title !== title) iframe.title = title;
  }
  const hosts = root.querySelectorAll<HTMLElement>('[data-video-host]:not([data-wired])');
  for (const host of hosts) {
    host.dataset.wired = '1';
    const btn = host.querySelector<HTMLButtonElement>('[data-load-video]');
    if (!btn) continue;
    btn.addEventListener('click', () => {
      const provider = host.dataset.provider;
      const id = (host.dataset.vid ?? '').trim();
      // Build-time validation requires a non-blank id, but the admin
      // preview can render an unsaved/blank one — never build an embed
      // URL with an empty id segment and strand a blank player frame.
      if (!id) {
        btn.textContent = "This video isn't available yet";
        return;
      }
      const src =
        provider === 'vimeo'
          ? `https://player.vimeo.com/video/${encodeURIComponent(id)}?autoplay=1`
          : `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1`;
      const iframe = document.createElement('iframe');
      iframe.src = src;
      // Same empty-string trap as the model alt above: a preview video
      // row with an id but no label yet gets data-label="", and ??
      // would title the frame with nothing for screen readers.
      iframe.title = host.dataset.label?.trim() || 'Video';
      iframe.allow = 'accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture';
      iframe.allowFullscreen = true;
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      // No loading="lazy": the iframe exists only after an explicit play
      // click, so it should load (and autoplay) immediately.
      iframe.className = 'video-iframe';
      // Parity with wireModelViewers above: if the embed fails to load,
      // the label and button are already replaced, leaving a dead frame
      // with no way back. Keep the original children so they can be
      // restored as-is; the button keeps its listener, so retrying just
      // works. (Cross-origin frames don't fire 'error' for every
      // failure mode, but when it does fire the slot must recover.)
      const original = [...host.childNodes];
      iframe.addEventListener(
        'error',
        () => {
          if (!host.contains(iframe)) return;
          host.replaceChildren(...original);
          btn.disabled = false;
          btn.textContent = 'The video failed to load — tap to try again';
          btn.focus({ preventScroll: true });
        },
        { once: true },
      );
      host.replaceChildren(iframe);
      // The clicked button is gone; land keyboard/SR focus on the player.
      iframe.focus({ preventScroll: true });
    });
  }
}

export function wireProjectMedia(root: ParentNode = document): void {
  wireModelViewers(root);
  wireVideos(root);
}
