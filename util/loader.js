// Page loader: branding-iron stamp slam + scatter-brush progress bar + chalkboard-eraser wipe.
import { STAMP } from './rough-border.js?v=3';
import { startSmoke } from './smoke.js?v=14';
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
    if (reduce) {
      loader.remove();
      root.classList.add('ys-ready');
      window.dispatchEvent(new Event('ys-ready'));
      return;
    }
    // fine mask: each swipe is made of many thin bristle lines with ragged, uneven leading edges
    const W = 560, H = 350;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'destination-out';
    const setMask = () => {
      const u = 'url(' + cv.toDataURL() + ')';
      dark.style.webkitMaskImage = dark.style.maskImage = u;
    };
    dark.style.webkitMaskSize = dark.style.maskSize = '100% 100%';
    setMask();

    const rows = 14, bandH = H / rows, bandSpan = bandH * 1.3, step = 2;
    const lines = Math.ceil(bandSpan / step);
    const segT = 105;
    const swipes = [];
    for (let r = 0; r < rows; r++) {
      const dir = r % 2 === 0 ? 1 : -1;
      const off = [], thick = [], alpha = [];
      let o = 0;
      for (let j = 0; j < lines; j++) {
        o += (rnd() - 0.5) * 10; // smooth-ish ragged front
        o *= 0.92;
        off.push(o + (rnd() - 0.5) * 10);
        thick.push(step + 0.8 + rnd() * 1.6); // always overlaps the next line: no gaps left behind
        alpha.push(1);
      }
      swipes.push({ dir, cy: bandH * (r + 0.5), tilt: (rnd() - 0.5) * 18, off, thick, alpha });
    }
    const ease = (x) => x * x * (3 - 2 * x);
    const t0 = performance.now();
    let prevX = null, prevSw = -1;

    function step_(now) {
      const k = Math.max(0, Math.min((now - t0) / (segT * rows), 1));
      const sw = Math.min(Math.floor(k * rows), rows - 1);
      const lk = ease(Math.min(k * rows - sw, 1));
      const S = swipes[sw];
      const from = S.dir > 0 ? -30 : W + 30, to = S.dir > 0 ? W + 30 : -30;
      const x = from + (to - from) * lk;
      if (prevSw !== sw) { prevX = from; prevSw = sw; }
      for (let j = 0; j < lines; j++) {
        const y = S.cy - bandSpan / 2 + j * step + S.tilt * ((x / W) - 0.5);
        const lead = x + S.off[j] * S.dir;
        const x0 = Math.min(prevX, lead) - 2, x1 = Math.max(prevX, lead) + 2;
        g.globalAlpha = S.alpha[j];
        g.fillRect(x0, y, x1 - x0, S.thick[j]);
      }
      g.globalAlpha = 1;
      prevX = x;
      setMask();
      if (k < 1) return requestAnimationFrame(step_);
      g.fillRect(0, 0, W, H); // make sure nothing at all is left
      setMask();
      setTimeout(() => {
        loader.remove(); // only the bare slab (page background) is left
        setTimeout(() => {
          smoke?.settle();
          root.classList.add('ys-ready'); // now the elements load in
          window.dispatchEvent(new Event('ys-ready'));
        }, 550);
      }, 60);
    }
    requestAnimationFrame(step_);
  }
}
