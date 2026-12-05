// Paint-roller print: a roller (not drawn) rolls across the photo and prints it left → right.
// Pass 1 leaves streaky, uneven coverage with a ragged leading edge; pass 2 fills in what was missed.
export function rollReveal(el, done) {
  const W = 360, H = 270;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const set = () => {
    const u = 'url(' + cv.toDataURL() + ')';
    el.style.webkitMaskImage = el.style.maskImage = u;
  };
  el.style.webkitMaskSize = el.style.maskSize = '100% 100%';
  el.style.webkitMaskRepeat = el.style.maskRepeat = 'no-repeat';
  set(); // fully transparent before it becomes visible
  el.classList.add('is-in');

  let seed = (Math.random() * 1e6) | 0 || 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const rows = H; // one canvas row per mask pixel: fine nap streaks
  const edge = new Float32Array(rows);
  const cover = new Float32Array(rows);
  let o = 0;
  for (let j = 0; j < rows; j++) {
    o = o * 0.85 + (rnd() - 0.5) * 9;
    edge[j] = o + (rnd() - 0.5) * 6;
    cover[j] = 0.45 + rnd() * 0.5; // how much paint this strip of the roller carries
  }
  // three passes, back and forth; each leaves streaky paint, the last one fills everything in
  const passes = [0, 1, 2].map((i) => ({
    dur: 230,
    last: i === 2,
    // different strips of the roller are loaded on each pass so the coverage builds up unevenly
    // the first pass barely leaves anything; paint builds up pass by pass
    gain: Float32Array.from({ length: rows }, () => [0.06, 0.28, 1][i] + rnd() * 0.15),
  }));
  let pi = 0, t0 = null, prev = null;
  const ease = (x) => 1 - Math.pow(1 - x, 1.8);
  function frame(now) {
    const P = passes[pi];
    const dir = pi % 2 === 0 ? 1 : -1;
    if (t0 === null) t0 = now;
    const k = Math.min((now - t0) / P.dur, 1);
    const x = dir > 0 ? -30 + (W + 60) * ease(k) : W + 30 - (W + 60) * ease(k);
    if (prev === null) prev = dir > 0 ? -30 : W + 30;
    for (let j = 0; j < rows; j++) {
      const lead = x + edge[j] * dir;
      const x0 = Math.min(prev, lead) - 1, x1 = Math.max(prev, lead) + 1;
      g.fillStyle = 'rgba(0,0,0,' + (P.last ? 1 : P.gain[j]).toFixed(2) + ')';
      g.fillRect(x0, j, Math.max(x1 - x0, 1), 1.4);
    }
    if (!P.last) {
      g.fillStyle = 'rgba(0,0,0,.85)';
      for (let i = 0; i < 40; i++) g.fillRect(x + dir * (2 + rnd() * 14), rnd() * H, 1 + rnd(), 1);
    }
    prev = x;
    set();
    if (k < 1) return requestAnimationFrame(frame);
    if (++pi < passes.length) {
      t0 = null; prev = null;
      return requestAnimationFrame(frame);
    }
    el.style.webkitMaskImage = el.style.maskImage = 'none'; // fully printed: drop the mask
    done?.();
  }
  requestAnimationFrame(frame);
}
