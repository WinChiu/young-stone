// Auto-running marquee rows + dish photo row.
// [data-parallax-x="<speed>"]  -> row drifts on its own; sign = direction, |speed| scales the drift.
//                                 Scrolling the page speeds the drift up (eased back down once you stop).
// [data-parallax-y="<speed>"]  -> translateY follows scroll (depth effect)
// Elements keep their own CSS rotation via the --rot custom property.
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const BASE = 50;        // px/s at |speed| = 1 on a 1440px-wide screen
const BOOST = 0.55;     // extra px/s per px/s of scroll velocity
const BOOST_MAX = 1600; // cap on the scroll boost, px/s
const EASE = 0.08;      // how fast the boost follows the scroll velocity (per frame)

const yItems = [...document.querySelectorAll('[data-parallax-y]')];

// the dish row has no repeated content: append a copy of the set so it can loop without a gap
document.querySelectorAll('.dish-row-track').forEach((track) => {
  [...track.children].forEach((img) => {
    const c = img.cloneNode(true);
    c.setAttribute('aria-hidden', 'true');
    c.removeAttribute('loading'); // the copy is visible as soon as the loop wraps
    track.appendChild(c);
  });
});

const rows = [...document.querySelectorAll('[data-parallax-x]')].map((el) => ({
  el,
  host: el.closest('[data-parallax-host]') || el,
  dir: Math.sign(parseFloat(el.dataset.parallaxX || 0)) || 1,
  mag: Math.abs(parseFloat(el.dataset.parallaxX || 0)) || 1,
  pos: 0,
  period: 0,
}));

function measure() {
  rows.forEach((r) => {
    const kids = r.el.children;
    if (kids.length < 2) return;
    if (r.el.classList.contains('dish-row-track')) {
      // second copy starts after exactly one set (incl. gap)
      const half = kids.length / 2;
      r.period = kids[half].offsetLeft - kids[0].offsetLeft;
    } else {
      // text rows: <span/><em/> pairs repeat
      r.period = kids[2] ? kids[2].offsetLeft - kids[0].offsetLeft : 0;
    }
  });
}

function updateY() {
  const vh = window.innerHeight;
  yItems.forEach((el) => {
    const host = el.closest('[data-parallax-host]') || el;
    const rect = host.getBoundingClientRect();
    if (rect.bottom < -200 || rect.top > vh + 200) return;
    const offset = rect.top + rect.height / 2 - vh / 2;
    el.style.setProperty('--py', `${(-offset * parseFloat(el.dataset.parallaxY || 0)).toFixed(1)}px`);
  });
}

if (!reduceMotion.matches && rows.length) {
  let lastY = window.scrollY;
  let last = performance.now();
  let boost = 0;

  measure();
  window.addEventListener('resize', measure);
  window.addEventListener('load', measure);
  document.fonts?.ready.then(measure);

  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const y = window.scrollY;
    const vel = dt > 0 ? Math.abs(y - lastY) / dt : 0;
    lastY = y;
    boost += (Math.min(vel * BOOST, BOOST_MAX) - boost) * EASE;
    if (boost < 0.5) boost = 0;

    const vh = window.innerHeight;
    const scale = window.innerWidth / 1440;
    rows.forEach((r) => {
      if (!r.period) return;
      const rect = r.host.getBoundingClientRect();
      if (rect.bottom < -200 || rect.top > vh + 200) return; // off screen: leave it be
      r.pos += r.dir * (BASE * r.mag * scale + boost * r.mag) * dt;
      // wrap into [-period, 0) so the loop is seamless
      const p = (((r.pos % r.period) + r.period) % r.period) - r.period;
      r.el.style.setProperty('--px', `${p.toFixed(1)}px`);
    });
    updateY();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
} else {
  // reduced motion: keep the static depth offset only
  const upd = () => updateY();
  window.addEventListener('scroll', upd, { passive: true });
  upd();
}
