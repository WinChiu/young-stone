// Paint-roller print: a roller (not drawn) rolls across the photo and prints it left → right.
// Pass 1 leaves streaky, uneven coverage with a ragged leading edge; later passes fill in what was missed.
// The mask is a stack of thin horizontal strips, each its own CSS gradient, restyled every frame.
// (No canvas/data-URL masks: Safari decodes those asynchronously and skips frames, which looked like glitching.)
export function rollReveal(el, done) {
  const ROWS = 72;
  const SOFT = 6; // px of soft fade on the roller's leading edge
  const rowH = 100 / ROWS;
  const mobile = window.innerWidth < 769;
  const PASS_MS = mobile ? 300 : 230;

  const solid = (a) => 'linear-gradient(rgba(0,0,0,' + a.toFixed(3) + '),rgba(0,0,0,' + a.toFixed(3) + '))';
  el.style.webkitMaskRepeat = el.style.maskRepeat = 'no-repeat';
  el.style.webkitMaskSize = el.style.maskSize = Array(ROWS).fill('100% ' + rowH + '%').join(',');
  el.style.webkitMaskPosition = el.style.maskPosition = Array.from(
    { length: ROWS },
    (_, j) => '0 ' + ((j * rowH) / (100 - rowH)) * 100 + '%'
  ).join(',');
  const setMask = (layers) => (el.style.webkitMaskImage = el.style.maskImage = layers.join(','));
  setMask(Array(ROWS).fill(solid(0))); // fully transparent before it becomes visible
  el.classList.add('is-in');

  let seed = (Math.random() * 1e6) | 0 || 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  // ragged leading edge per strip, in % of the width
  const edge = new Float32Array(ROWS);
  let o = 0;
  for (let j = 0; j < ROWS; j++) {
    o = o * 0.8 + (rnd() - 0.5) * 7;
    edge[j] = o + (rnd() - 0.5) * 4;
  }
  // three passes, back and forth; paint builds up unevenly, the last pass fills everything in
  const gains = [0, 1, 2].map((i) => Float32Array.from({ length: ROWS }, () => (i === 2 ? 1 : [0.1, 0.35][i] + rnd() * 0.3)));
  const acc = new Float32Array(ROWS); // paint already on each strip

  const ease = (x) => 1 - Math.pow(1 - x, 1.8);
  let pi = 0, t0 = null;
  function frame(now) {
    const dir = pi % 2 === 0 ? 1 : -1;
    if (t0 === null) t0 = now;
    const k = Math.min((now - t0) / PASS_MS, 1);
    const front = (dir > 0 ? -8 + 116 * ease(k) : 108 - 116 * ease(k)); // % of width
    const layers = new Array(ROWS);
    for (let j = 0; j < ROWS; j++) {
      const old = acc[j];
      const nw = 1 - (1 - old) * (1 - gains[pi][j]);
      const lead = front + edge[j] * dir;
      if (dir > 0) {
        if (lead <= 0) layers[j] = solid(old);
        else if (lead >= 100) layers[j] = solid(nw);
        else layers[j] = 'linear-gradient(90deg,rgba(0,0,0,' + nw.toFixed(3) + ') calc(' + lead.toFixed(2) + '% - ' + SOFT + 'px),rgba(0,0,0,' + old.toFixed(3) + ') ' + lead.toFixed(2) + '%)';
      } else {
        if (lead >= 100) layers[j] = solid(old);
        else if (lead <= 0) layers[j] = solid(nw);
        else layers[j] = 'linear-gradient(90deg,rgba(0,0,0,' + old.toFixed(3) + ') ' + lead.toFixed(2) + '%,rgba(0,0,0,' + nw.toFixed(3) + ') calc(' + lead.toFixed(2) + '% + ' + SOFT + 'px))';
      }
    }
    setMask(layers);
    if (k < 1) return requestAnimationFrame(frame);
    for (let j = 0; j < ROWS; j++) acc[j] = 1 - (1 - acc[j]) * (1 - gains[pi][j]);
    if (++pi < gains.length) {
      t0 = null;
      return requestAnimationFrame(frame);
    }
    el.style.webkitMaskImage = el.style.maskImage = 'none'; // fully printed: drop the mask
    el.style.webkitMaskSize = el.style.maskSize = el.style.webkitMaskPosition = el.style.maskPosition = '';
    done?.();
  }
  requestAnimationFrame(frame);
}
