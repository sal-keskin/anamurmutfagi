(() => {
  'use strict';

  const params = new URLSearchParams(window.location.search);
  const isScreenshot = params.get('screenshot') === '1';
  const forceReducedMotion = params.get('reducedMotion') === '1';
  const forcedP = params.has('p') ? Math.max(0, Math.min(1, parseFloat(params.get('p')) || 0)) : null;

  const prefersReduced =
    forceReducedMotion ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasFinePointer =
    !prefersReduced &&
    !isScreenshot &&
    window.matchMedia('(pointer: fine)').matches;

  const loader = document.getElementById('stage-loader');
  const header = document.getElementById('corner-header');
  const brandHome = document.getElementById('brand-home');
  const scenes = Array.from(document.querySelectorAll('.scene'));

  const wipes = {
    1: document.getElementById('wipe-1'),
    2: document.getElementById('wipe-2'),
    3: [document.getElementById('wipe-3-left'), document.getElementById('wipe-3-right')],
    4: document.getElementById('wipe-4'),
    5: document.getElementById('wipe-5'),
  };

  /**
   * 6-Scene timeline with 5 strictly one-way physical transitions:
   * S0 Cover:     0.000 .. 0.130  | Wipe 1 (Stone Pier Right->Left):     0.130 .. 0.190
   * S1 Gölevez:   0.190 .. 0.330  | Wipe 2 (Timber Ledge Bottom->Top):   0.330 .. 0.390
   * S2 Sıkma:     0.390 .. 0.530  | Wipe 3 (Marine Shutters Close/Part): 0.530 .. 0.590
   * S3 Batırık:   0.590 .. 0.730  | Wipe 4 (Limestone Col Left->Right):  0.730 .. 0.790
   * S4 Muz/Sams.: 0.790 .. 0.900  | Wipe 5 (Twilight Beam Top->Bottom):  0.900 .. 0.950
   * S5 Finale:    0.950 .. 1.000
   */
  const TRANSITIONS = [
    { from: 0, to: 1, start: 0.13, end: 0.19, type: 'right-to-left', wipeId: 1 },
    { from: 1, to: 2, start: 0.33, end: 0.39, type: 'bottom-to-top', wipeId: 2 },
    { from: 2, to: 3, start: 0.53, end: 0.59, type: 'shutters', wipeId: 3 },
    { from: 3, to: 4, start: 0.73, end: 0.79, type: 'left-to-right', wipeId: 4 },
    { from: 4, to: 5, start: 0.90, end: 0.95, type: 'top-to-bottom', wipeId: 5 },
  ];

  const SCENE_WINDOWS = [
    { start: 0.0, end: 0.19 },
    { start: 0.13, end: 0.39 },
    { start: 0.33, end: 0.59 },
    { start: 0.53, end: 0.79 },
    { start: 0.73, end: 0.95 },
    { start: 0.90, end: 1.0 },
  ];

  // Rest window for within-scene parallax drift
  const REST_WINDOWS = [
    { start: 0.0, end: 0.13 },
    { start: 0.19, end: 0.33 },
    { start: 0.39, end: 0.53 },
    { start: 0.59, end: 0.73 },
    { start: 0.79, end: 0.90 },
    { start: 0.95, end: 1.0 },
  ];

  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

  let currentP = forcedP !== null ? forcedP : 0;
  let targetP = currentP;
  let pointerX = 0;
  let pointerY = 0;
  let smoothPointerX = 0;
  let smoothPointerY = 0;

  // Cache DOM refs per scene (including viewport-locked copy layers)
  const copyLayers = Array.from(document.querySelectorAll('.copy-layer[data-copy-scene]'));
  const sceneCache = scenes.map((el, i) => ({
    el,
    sceneImg: el.querySelector('[data-depth="scene"]'),
    titleEl: el.querySelector('[data-depth="title"]'),
    midImg: el.querySelector('[data-depth="mid"]'),
    nearLeft: el.querySelector('[data-depth="near-left"]'),
    nearRight: el.querySelector('[data-depth="near-right"]'),
    copyLayer: copyLayers.find((c) => Number(c.dataset.copyScene) === i) || null,
  }));

  function hideWipe(el) {
    if (!el) return;
    el.style.visibility = 'hidden';
    el.style.transform = 'none';
    el.style.willChange = 'auto';
  }

  function hideAllWipes() {
    hideWipe(wipes[1]);
    hideWipe(wipes[2]);
    hideWipe(wipes[3][0]);
    hideWipe(wipes[3][1]);
    hideWipe(wipes[4]);
    hideWipe(wipes[5]);
  }

  function applySceneDepth(idx, localT, px, py) {
    const s = sceneCache[idx];
    const motion = prefersReduced ? 0 : 1;
    const pFactor = hasFinePointer ? 1 : 0;

    // Scene 0 (Cover): monumental Z-sandwiched title + parting banana fronds + rising palm
    if (idx === 0) {
      const zScale = lerp(1.08, 1.15, localT * motion);
      const zY = lerp(0, -1.6, localT * motion);
      s.sceneImg.style.transform = `translate3d(${(-px * 0.55 * pFactor).toFixed(2)}%, ${(zY - py * 0.4 * pFactor).toFixed(2)}%, 0) scale(${zScale.toFixed(4)})`;

      if (s.titleEl) {
        const tY = lerp(0, -5.5, localT * motion);
        const tScale = lerp(1.0, 1.07, localT * motion);
        const tOp = clamp01(1 - Math.max(0, (localT - 0.55) / 0.42));
        s.titleEl.style.transform = `translate3d(${(px * 0.45 * pFactor).toFixed(2)}%, ${(tY + py * 0.35 * pFactor).toFixed(2)}%, 0) scale(${tScale.toFixed(4)})`;
        s.titleEl.style.opacity = tOp.toFixed(3);
      }

      if (s.midImg) {
        // Grounded banana palm shifts faster than sky & title -> unmistakable 2.5D Z-sandwich!
        const mX = lerp(0, -3.2, localT * motion);
        const mY = lerp(2.0, -2.5, localT * motion);
        const mScale = lerp(1.04, 1.18, localT * motion);
        s.midImg.style.transform = `translate3d(${(mX + px * 1.35 * pFactor).toFixed(2)}%, ${(mY + py * 0.85 * pFactor).toFixed(2)}%, 0) scale(${mScale.toFixed(4)})`;
      }

      if (s.nearLeft) {
        // Asymmetric outward tuck + parting outward as you dive into Anamur
        const nlX = lerp(-4.5, -18.5, localT * motion);
        const nlY = lerp(0, 3.5, localT * motion);
        s.nearLeft.style.transform = `translate3d(${(nlX + px * 2.2 * pFactor).toFixed(2)}%, ${(nlY + py * 1.2 * pFactor).toFixed(2)}%, 0) scale(${lerp(1.04, 1.2, localT * motion).toFixed(4)})`;
      }

      if (s.nearRight) {
        const nrX = lerp(5.0, 19.0, localT * motion);
        const nrY = lerp(0, -3.0, localT * motion);
        s.nearRight.style.transform = `translate3d(${(nrX + px * 2.2 * pFactor).toFixed(2)}%, ${(nrY + py * 1.2 * pFactor).toFixed(2)}%, 0) scale(${lerp(1.04, 1.2, localT * motion).toFixed(4)})`;
      }

      if (s.copyLayer) {
        const subOp = clamp01(1 - Math.max(0, (localT - 0.5) / 0.4));
        s.copyLayer.style.opacity = subOp.toFixed(3);
        s.copyLayer.style.transform = `translate3d(0, ${lerp(0, -18, localT * motion).toFixed(1)}px, 0)`;
      }
      return;
    }

    // Scenes 1..5: cohesive 3-plane parallax drift with asymmetric outer-edge clamping
    const panDir = idx % 2 === 1 ? -1 : 1;
    const baseScale = lerp(1.10, 1.16, localT * motion);
    const baseTx = lerp(-1.2 * panDir, 1.4 * panDir, localT * motion);
    const baseTy = lerp(0.8, -1.0, localT * motion);

    s.sceneImg.style.transform = `translate3d(${(baseTx - px * 0.5 * pFactor).toFixed(2)}%, ${(baseTy - py * 0.35 * pFactor).toFixed(2)}%, 0) scale(${baseScale.toFixed(4)})`;

    if (s.midImg) {
      // Bottom/corner grounded midground drifts 1.7x faster, kept safely anchored off bottom edge
      const midTx = lerp(-2.0 * panDir, 2.2 * panDir, localT * motion);
      const midTy = lerp(3.4, 0.2, localT * motion);
      s.midImg.style.transform = `translate3d(${(midTx + px * 1.15 * pFactor).toFixed(2)}%, ${(midTy + py * 0.7 * pFactor).toFixed(2)}%, 0) scale(${lerp(1.06, 1.13, localT * motion).toFixed(4)})`;
    }

    if (s.nearLeft) {
      // Left-anchored cutout: strictly tucked outward (negative X), never exposing cut edge
      const extraTuck = idx === 3 ? -7.5 : idx === 5 ? -5.0 : -1.8;
      const nlTx = lerp(extraTuck, extraTuck - 4.2, localT * motion);
      const nlTy = lerp(0.8, -1.8, localT * motion);
      s.nearLeft.style.transform = `translate3d(${(nlTx + Math.min(0, px * 1.8) * pFactor).toFixed(2)}%, ${(nlTy + py * 1.0 * pFactor).toFixed(2)}%, 0) scale(${lerp(1.05, 1.14, localT * motion).toFixed(4)})`;
    }

    if (s.nearRight) {
      // Right-anchored cutout: strictly tucked outward (positive X) so background hero stays open
      const extraTuck = idx === 1 ? 10.5 : idx === 3 ? 7.5 : idx === 4 ? 8.5 : 5.5;
      const nrTx = lerp(extraTuck, extraTuck + 4.4, localT * motion);
      const nrTy = lerp(-0.8, 1.8, localT * motion);
      s.nearRight.style.transform = `translate3d(${(nrTx + Math.max(0, px * 1.8) * pFactor).toFixed(2)}%, ${(nrTy + py * 1.0 * pFactor).toFixed(2)}%, 0) scale(${lerp(1.05, 1.14, localT * motion).toFixed(4)})`;
    }

    if (s.copyLayer) {
      // Keep copy rock-solid legible across rest window; gentle drift without ever clipping
      const copyY = lerp(8, -8, localT * motion);
      s.copyLayer.style.opacity = '1';
      s.copyLayer.style.transform = `translate3d(0, ${copyY.toFixed(1)}px, 0)`;
    }
  }

  function render(p) {
    hideAllWipes();

    // 1. Header chrome: completely hidden & inert at p=0 (and during opening cover rest)
    const showHeader = p >= 0.045;
    if (showHeader) {
      header.classList.remove('is-hidden');
      header.removeAttribute('inert');
    } else {
      header.classList.add('is-hidden');
      header.setAttribute('inert', '');
    }

    // Determine active transition (strict boundaries: zero pre-activation padding!)
    let activeTrans = null;
    for (const tr of TRANSITIONS) {
      if (p >= tr.start && p <= tr.end) {
        activeTrans = tr;
        break;
      }
    }

    // Determine dominant scene for header ink polarity & interactive pointer events
    let dominantScene = 0;
    if (activeTrans) {
      const tt = (p - activeTrans.start) / (activeTrans.end - activeTrans.start);
      dominantScene = tt < 0.5 ? activeTrans.from : activeTrans.to;
    } else {
      for (let i = 0; i < REST_WINDOWS.length; i++) {
        if (p >= REST_WINDOWS[i].start && p <= REST_WINDOWS[i].end) {
          dominantScene = i;
          break;
        }
      }
    }

    // Adaptive dark ink header on bright sunlit scenes (Cover pale sky & Batırık pale limestone),
    // staying crisp light ink while dark shutters or incoming dark scenes cover the top-left wordmark!
    let useDarkHeader = dominantScene === 0 || dominantScene === 3;
    if (activeTrans) {
      const rawT = clamp01((p - activeTrans.start) / (activeTrans.end - activeTrans.start));
      if (activeTrans.type === 'shutters') {
        useDarkHeader = rawT > 0.78;
      } else if (activeTrans.from === 0 && activeTrans.to === 1) {
        useDarkHeader = rawT < 0.65;
      } else if (activeTrans.from === 3 && activeTrans.to === 4) {
        useDarkHeader = rawT < 0.35;
      }
    }
    header.classList.toggle('is-dark-ink', useDarkHeader);

    // 2. Activate only currently visible scenes (<= 2 scenes at any p, culling all others!)
    for (let i = 0; i < sceneCache.length; i++) {
      const s = sceneCache[i];
      let visible = false;
      let zOrder = 1;
      let clip = 'none';

      if (activeTrans) {
        if (i === activeTrans.from) {
          visible = true;
          zOrder = 10;
        } else if (i === activeTrans.to) {
          visible = true;
          zOrder = 20;
        }
      } else if (i === dominantScene) {
        visible = true;
        zOrder = 10;
      }

      if (!visible) {
        s.el.classList.remove('is-active', 'is-interactive');
        s.el.style.visibility = 'hidden';
        s.el.style.clipPath = 'none';
        s.el.style.zIndex = '1';
        s.sceneImg.style.willChange = 'auto';
        if (s.midImg) s.midImg.style.willChange = 'auto';
        if (s.nearLeft) s.nearLeft.style.willChange = 'auto';
        if (s.nearRight) s.nearRight.style.willChange = 'auto';
        if (s.copyLayer) {
          s.copyLayer.classList.remove('is-active', 'is-interactive');
          s.copyLayer.style.visibility = 'hidden';
          s.copyLayer.style.opacity = '0';
          s.copyLayer.setAttribute('inert', '');
        }
        continue;
      }

      s.el.classList.add('is-active');
      s.el.classList.toggle('is-interactive', i === dominantScene);
      s.el.style.visibility = 'visible';
      s.el.style.zIndex = String(zOrder);
      s.sceneImg.style.willChange = 'transform';

      const rw = REST_WINDOWS[i];
      const localT = clamp01((p - rw.start) / Math.max(0.0001, rw.end - rw.start));
      applySceneDepth(i, localT, smoothPointerX, smoothPointerY);
      s.el.style.clipPath = clip;

      if (s.copyLayer) {
        let copyAlpha = 1;
        if (i === 0) {
          copyAlpha = clamp01(1 - Math.max(0, (localT - 0.52) / 0.42));
        }
        if (activeTrans) {
          const rawT = clamp01((p - activeTrans.start) / (activeTrans.end - activeTrans.start));
          if (i === activeTrans.from) {
            copyAlpha *= clamp01(1 - rawT / 0.24);
          } else if (i === activeTrans.to) {
            copyAlpha *= clamp01((rawT - 0.76) / 0.24);
          }
        }
        const showCopy = copyAlpha > 0.01;
        s.copyLayer.classList.toggle('is-active', showCopy);
        s.copyLayer.classList.toggle('is-interactive', showCopy && i === dominantScene && !activeTrans);
        s.copyLayer.style.visibility = showCopy ? 'visible' : 'hidden';
        s.copyLayer.style.opacity = copyAlpha.toFixed(3);
        if (showCopy && i === dominantScene && !activeTrans) {
          s.copyLayer.removeAttribute('inert');
        } else {
          s.copyLayer.setAttribute('inert', '');
        }
      }
    }

    // 3. Apply strictly one-way physical wipes & solid-spine clip-path masking
    if (activeTrans) {
      const rawT = clamp01((p - activeTrans.start) / (activeTrans.end - activeTrans.start));
      const t = easeInOut(rawT);
      const fromEl = sceneCache[activeTrans.from].el;
      const toEl = sceneCache[activeTrans.to].el;

      if (prefersReduced) {
        // Reduced motion: clean instant cut at midpoint without sliding bars
        fromEl.style.visibility = rawT < 0.5 ? 'visible' : 'hidden';
        toEl.style.visibility = rawT >= 0.5 ? 'visible' : 'hidden';
        toEl.style.clipPath = 'none';
        return;
      }

      if (activeTrans.type === 'right-to-left') {
        // Pier solid spine is centered at 50% (34.5%..65.5%). Move pier from +72% to -72% -> clears 100% both sides!
        const wipeEl = wipes[activeTrans.wipeId];
        const txPct = lerp(72, -72, t);
        const seamPct = clamp01((50 + txPct) / 100) * 100;
        wipeEl.style.visibility = 'visible';
        wipeEl.style.willChange = 'transform';
        wipeEl.style.transform = `translate3d(${txPct.toFixed(2)}%, 0, 0) scale(1.04)`;
        // Incoming scene revealed strictly to the right of the opaque stone pier center spine
        toEl.style.clipPath = `inset(0 0 0 ${seamPct.toFixed(2)}%)`;
      } else if (activeTrans.type === 'left-to-right') {
        // Column solid spine centered at 50%. Move Left -> Right from -72% to +72%
        const wipeEl = wipes[activeTrans.wipeId];
        const txPct = lerp(-72, 72, t);
        const rightInset = clamp01(1 - (50 + txPct) / 100) * 100;
        wipeEl.style.visibility = 'visible';
        wipeEl.style.willChange = 'transform';
        wipeEl.style.transform = `translate3d(${txPct.toFixed(2)}%, 0, 0) scale(1.04)`;
        // Incoming scene revealed strictly to the left of the opaque limestone column spine
        toEl.style.clipPath = `inset(0 ${rightInset.toFixed(2)}% 0 0)`;
      } else if (activeTrans.type === 'bottom-to-top') {
        // Horizontal wood ledge solid band at 34.6%..65.4%. Move Bottom -> Top from +72% to -72%
        const wipeEl = wipes[activeTrans.wipeId];
        const tyPct = lerp(72, -72, t);
        const topInset = clamp01((50 + tyPct) / 100) * 100;
        wipeEl.style.visibility = 'visible';
        wipeEl.style.willChange = 'transform';
        wipeEl.style.transform = `translate3d(0, ${tyPct.toFixed(2)}%, 0) scale(1.04)`;
        // Incoming scene revealed strictly below the opaque horizontal hearth ledge spine
        toEl.style.clipPath = `inset(${topInset.toFixed(2)}% 0 0 0)`;
      } else if (activeTrans.type === 'top-to-bottom') {
        // Horizontal twilight beam moves Top -> Bottom from -72% to +72%
        const wipeEl = wipes[activeTrans.wipeId];
        const tyPct = lerp(-72, 72, t);
        const bottomInset = clamp01(1 - (50 + tyPct) / 100) * 100;
        wipeEl.style.visibility = 'visible';
        wipeEl.style.willChange = 'transform';
        wipeEl.style.transform = `translate3d(0, ${tyPct.toFixed(2)}%, 0) scale(1.04)`;
        // Incoming scene revealed strictly above the opaque horizontal twilight beam spine
        toEl.style.clipPath = `inset(0 0 ${bottomInset.toFixed(2)}% 0)`;
      } else if (activeTrans.type === 'shutters') {
        // Symmetrical painted marine shutters close completely (0..0.44), hold closed (0.44..0.56) swapping scene at 0.50, then part cleanly offscreen (0.56..1.0)
        const [leftSh, rightSh] = wipes[activeTrans.wipeId];
        let offset = 0;
        if (rawT < 0.44) {
          offset = lerp(58, 0, easeInOut(rawT / 0.44));
        } else if (rawT <= 0.56) {
          offset = 0;
        } else {
          offset = lerp(0, 58, easeInOut((rawT - 0.56) / 0.44));
        }
        leftSh.style.visibility = 'visible';
        rightSh.style.visibility = 'visible';
        leftSh.style.willChange = 'transform';
        rightSh.style.willChange = 'transform';
        leftSh.style.transform = `translate3d(${(-offset).toFixed(2)}%, 0, 0)`;
        rightSh.style.transform = `translate3d(${offset.toFixed(2)}%, 0, 0)`;

        // Swap cleanly behind closed shutters at rawT = 0.50!
        if (rawT < 0.5) {
          fromEl.style.visibility = 'visible';
          toEl.style.visibility = 'hidden';
        } else {
          fromEl.style.visibility = 'hidden';
          toEl.style.visibility = 'visible';
        }
        toEl.style.clipPath = 'none';
      }
    }
  }

  // Scroll reading
  function getScrollProgress() {
    if (forcedP !== null) return forcedP;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    return clamp01(window.scrollY / maxScroll);
  }

  window.addEventListener(
    'scroll',
    () => {
      if (forcedP !== null) return;
      targetP = getScrollProgress();
    },
    { passive: true }
  );

  if (hasFinePointer) {
    window.addEventListener(
      'pointermove',
      (e) => {
        pointerX = (e.clientX / window.innerWidth - 0.5) * 2;
        pointerY = (e.clientY / window.innerHeight - 0.5) * 2;
      },
      { passive: true }
    );
  }

  // Brand wordmark returns smoothly to top
  brandHome?.addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
  });

  // Native <dialog> wiring + recipe tab switching
  const recipeDialog = document.getElementById('dialog-recipes');
  const tabButtons = Array.from(document.querySelectorAll('.tab-item'));
  const recipePanels = Array.from(document.querySelectorAll('.recipe-panel'));

  function selectRecipeTab(tabKey) {
    for (const btn of tabButtons) {
      const active = btn.dataset.tab === tabKey;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    }
    for (const panel of recipePanels) {
      const active = panel.dataset.panel === tabKey;
      panel.classList.toggle('is-active', active);
      panel.hidden = !active;
    }
  }

  for (const btn of tabButtons) {
    btn.addEventListener('click', () => selectRecipeTab(btn.dataset.tab));
  }

  for (const trigger of document.querySelectorAll('[data-open-dialog]')) {
    trigger.addEventListener('click', () => {
      const dlg = document.getElementById(trigger.dataset.openDialog);
      if (!dlg) return;
      if (trigger.dataset.recipeTab) {
        selectRecipeTab(trigger.dataset.recipeTab);
      }
      if (!dlg.open) dlg.showModal();
    });
  }

  for (const closer of document.querySelectorAll('[data-close-dialog]')) {
    closer.addEventListener('click', () => {
      const dlg = closer.closest('dialog');
      if (dlg && dlg.open) dlg.close();
    });
  }

  for (const dlg of document.querySelectorAll('dialog.sheet-dialog')) {
    dlg.addEventListener('click', (e) => {
      if (e.target === dlg) dlg.close();
    });
  }

  // Animation loop (disabled in ?screenshot=1 for deterministic single-frame rendering)
  function tick() {
    if (prefersReduced || isScreenshot) {
      currentP = targetP;
      smoothPointerX = 0;
      smoothPointerY = 0;
    } else {
      currentP += (targetP - currentP) * 0.14;
      if (Math.abs(targetP - currentP) < 0.0001) currentP = targetP;
      smoothPointerX += (pointerX - smoothPointerX) * 0.08;
      smoothPointerY += (pointerY - smoothPointerY) * 0.08;
    }
    render(currentP);
    if (!isScreenshot) requestAnimationFrame(tick);
  }

  // Wait for critical Beat-0 (or currently visible) images cleanly without Promise.all(decode) hang
  function waitForImages(imgList, timeoutMs = 4000) {
    return new Promise((resolve) => {
      let pending = 0;
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      const timer = setTimeout(done, timeoutMs);
      const onOne = () => {
        pending--;
        if (pending <= 0) {
          clearTimeout(timer);
          done();
        }
      };
      for (const img of imgList) {
        if (!img) continue;
        if (img.complete && img.naturalWidth > 0) continue;
        pending++;
        img.addEventListener('load', onOne, { once: true });
        img.addEventListener('error', onOne, { once: true });
      }
      if (pending === 0) {
        clearTimeout(timer);
        done();
      }
    });
  }

  // Warm-decode offscreen layers quietly after Beat 0 boots so transitions never flash blank
  function warmDecodeOffscreen() {
    const allImgs = Array.from(document.querySelectorAll('img.layer'));
    for (const img of allImgs) {
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {});
      }
    }
  }

  async function boot() {
    if (forcedP !== null) {
      currentP = forcedP;
      targetP = forcedP;
    } else {
      currentP = getScrollProgress();
      targetP = currentP;
    }

    render(currentP);

    const visibleImgs = Array.from(document.querySelectorAll('img.layer')).filter((img) => {
      const parentScene = img.closest('.scene');
      if (parentScene) return parentScene.classList.contains('is-active');
      return img.style.visibility === 'visible';
    });

    if (isScreenshot) {
      if (loader) loader.style.display = 'none';
      await waitForImages(visibleImgs, 6000);
      if (document.fonts && document.fonts.ready) {
        await document.fonts.ready;
      }
      render(currentP);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      document.body.id = 'screenshot-ready';
      return;
    }

    const beat0Imgs = Array.from(scenes[0].querySelectorAll('img.layer'));
    await waitForImages(beat0Imgs, 3500);
    if (loader) loader.classList.add('is-done');
    requestAnimationFrame(tick);
    setTimeout(warmDecodeOffscreen, 250);
  }

  boot();
})();
