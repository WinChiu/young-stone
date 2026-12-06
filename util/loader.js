// Page loader: branding-iron stamp slam + scatter-brush progress bar + chalkboard-eraser wipe.
import { STAMP } from './rough-border.js?v=5';
import { startSmoke } from './smoke.js?v=22';
import { stampPuffs } from './puffs.js';

const loader = document.getElementById('page-loader');
if (loader) {
  const NS = 'http://www.w3.org/2000/svg';
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MIN_SHOW = reduce ? 600 : 2600; // let the stamp slam play out
  const start = performance.now();

  // ---- no scrolling while loading (scrollbar stays, so the layout width never jumps) ----
  const stop = (e) => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const KEYS = new Set([' ', 'PageUp', 'PageDown', 'End', 'Home', 'ArrowUp', 'ArrowDown']);
  const onKey = (e) => KEYS.has(e.key) && stop(e);
  const onScroll = () => window.scrollTo(0, 0);
  const lockOpts = { passive: false, capture: true };
  window.addEventListener('wheel', stop, lockOpts);
  window.addEventListener('touchmove', stop, lockOpts);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('scroll', onScroll);
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  window.scrollTo(0, 0);
  const unlock = () => {
    window.removeEventListener('wheel', stop, lockOpts);
    window.removeEventListener('touchmove', stop, lockOpts);
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('scroll', onScroll);
  };
  window.addEventListener('ys-ready', unlock, { once: true });
  setTimeout(unlock, 20000); // safety net

  // ---- smoke: persistent WebGL smoke that survives the wipe (CSS bubbles are the fallback) ----
  const smokeHost = loader.querySelector('.ys-loader-smoke');
  const smoke = reduce ? null : startSmoke();
  const stampEl = loader.querySelector('.ys-loader-stamp');
  if (!reduce && stampEl) setTimeout(() => stampPuffs(stampEl, { count: 18, size: 54, reach: 90 }), 450);
  if (smoke) smokeHost?.classList.add('is-gl');

  // ---- scatter-brush bar (same stamp as the borders) ----
  const track = loader.querySelector('.ys-loader-track');
  const fill = loader.querySelector('.ys-loader-fill');
  const bar = loader.querySelector('.ys-loader-bar');
  let wseed = 11;
  const rnd = () => {
    wseed = (wseed * 16807) % 2147483647;
    return (wseed - 1) / 2147483646;
  };

  // drawn in real pixels (no stretching), rebuilt whenever the bar's size changes
  const defs = '<defs><path id="ys-loader-stamp" d="' + STAMP + '"/></defs>';
  function buildBar() {
    const W = Math.round(bar.clientWidth), H = Math.round(bar.clientHeight);
    if (!W || !H) return;
    let seed = 7;
    const brnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const k = H / 26; // stamp size follows bar thickness
    let stamps = '';
    for (let x = 6 * k; x < W - 6 * k; x += 3.1 * k) {
      const sc = (0.034 + brnd() * 0.03) * k;
      stamps +=
        '<use href="#ys-loader-stamp" transform="translate(' + x.toFixed(1) + ' ' + (H / 2 + (brnd() - 0.5) * 4 * k).toFixed(1) +
        ') rotate(' + Math.round(brnd() * 360) + ') scale(' + sc.toFixed(4) + ') translate(-163.7 -167.1)"/>';
    }
    [track, fill].forEach((svg) => {
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      svg.setAttribute('preserveAspectRatio', 'none'); // viewBox == pixel size, so this is 1:1
    });
    track.innerHTML = defs + stamps;
    fill.innerHTML = stamps;
  }
  buildBar();
  window.addEventListener('resize', buildBar);

  // ---- progress: eases toward 90%, jumps to 100% once the page is loaded ----
  const pctEl = document.getElementById('ys-loader-pct');
  let loaded = document.readyState === 'complete';
  let shown = 0;
  let finishing = false;
  window.addEventListener('load', () => (loaded = true));

  function frame(now) {
    const t = now - start;
    const target = loaded && t >= MIN_SHOW ? 100 : Math.min(90, 100 * (1 - Math.exp(-t / 1100)));
    shown += (target - shown) * (target === 100 ? 0.25 : 0.12);
    if (target === 100 && shown > 99.4) shown = 100;
    bar.style.setProperty('--p', shown.toFixed(1) + '%');
    pctEl.textContent = Math.round(shown);
    if (shown >= 100 && !finishing) {
      finishing = true;
      setTimeout(() => {
        try {
          wipe();
        } catch (err) {
          // never leave the visitor stuck behind the loader
          console.error(err);
          loader.remove();
          document.documentElement.classList.add('ys-ready');
          window.dispatchEvent(new Event('ys-ready'));
        }
      }, reduce ? 0 : 350);
      return;
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // ---- exit: chalkboard-eraser wipe ----
  const dark = loader.querySelector('.ys-loader-dark');
  function wipe() {
    const root = document.documentElement;
    const finish = () => {
      loader.remove(); // only the bare slab (page background) is left
      setTimeout(() => {
        smoke?.settle();
        root.classList.add('ys-ready'); // now the elements load in
        window.dispatchEvent(new Event('ys-ready'));
      }, reduce ? 0 : 550);
    };
    if (reduce) return finish();

    // The mask is made of thin horizontal strips, each its own CSS gradient, updated every frame.
    // (No canvas/data-URL masks: Safari decodes those asynchronously and skips frames.)
    const ROWS = 56, SWIPES = 12, G = ROWS / SWIPES;
    const SEG = window.innerWidth < 769 ? 150 : 115; // ms per swipe
    const SOFT = 7; // px of chalky fade on the leading edge
    const jit = Array.from({ length: ROWS }, () => rnd() * 0.16); // ragged front, per strip
    const rowH = 100 / ROWS;
    const MASK_SIZE = Array(ROWS).fill('100% ' + rowH + '%').join(',');
    const MASK_POS = Array.from({ length: ROWS }, (_, j) => '0 ' + ((j * rowH) / (100 - rowH)) * 100 + '%').join(',');
    dark.style.webkitMaskRepeat = dark.style.maskRepeat = 'no-repeat';
    dark.style.webkitMaskSize = dark.style.maskSize = MASK_SIZE;
    dark.style.webkitMaskPosition = dark.style.maskPosition = MASK_POS;

    const layer = (e, dir) => {
      if (e <= 0) return 'linear-gradient(#000,#000)';
      if (e >= 1) return 'linear-gradient(transparent,transparent)';
      const x = (e * 100).toFixed(2) + '%';
      return dir > 0
        ? 'linear-gradient(90deg,transparent ' + x + ',#000 calc(' + x + ' + ' + SOFT + 'px))'
        : 'linear-gradient(90deg,#000 calc(' + (100 - e * 100).toFixed(2) + '% - ' + SOFT + 'px),transparent ' + (100 - e * 100).toFixed(2) + '%)';
    };
    const ease = (x) => x * x * (3 - 2 * x);
    const t0 = performance.now();
    function step(now) {
      const t = Math.max(0, now - t0);
      const layers = [];
      let allDone = true;
      for (let j = 0; j < ROWS; j++) {
        const sw = Math.min(SWIPES - 1, Math.floor(j / G));
        const dir = sw % 2 === 0 ? 1 : -1;
        const p = ease(Math.min(Math.max((t - sw * SEG) / SEG, 0), 1));
        const e = Math.min(1, Math.max(0, p * 1.16 - jit[j]));
        if (e < 1) allDone = false;
        layers.push(layer(p >= 1 ? 1 : e, dir));
      }
      const m = layers.join(',');
      dark.style.webkitMaskImage = dark.style.maskImage = m;
      if (!allDone) return requestAnimationFrame(step);
      setTimeout(finish, 40);
    }
    requestAnimationFrame(step);
  }
}
