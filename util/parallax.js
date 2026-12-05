// Scroll parallax: horizontal marquee rows + dish photo row.
// [data-parallax-x="<speed>"]  -> translateX follows scroll (px per px scrolled, sign = direction)
// [data-parallax-y="<speed>"]  -> translateY follows scroll (depth effect)
// Elements keep their own CSS rotation via the --rot custom property.
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

const items = [...document.querySelectorAll('[data-parallax-x], [data-parallax-y]')];
let ticking = false;

function update() {
  ticking = false;
  const vh = window.innerHeight;
  items.forEach((el) => {
    const host = el.closest('[data-parallax-host]') || el;
    const rect = host.getBoundingClientRect();
    if (rect.bottom < -200 || rect.top > vh + 200) return;
    // 0 when host center is at viewport center, +/- as it moves away
    const offset = rect.top + rect.height / 2 - vh / 2;
    const sx = parseFloat(el.dataset.parallaxX || 0);
    const sy = parseFloat(el.dataset.parallaxY || 0);
    el.style.setProperty('--px', `${(-offset * sx).toFixed(1)}px`);
    el.style.setProperty('--py', `${(-offset * sy).toFixed(1)}px`);
  });
}

function requestUpdate() {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(update);
}

if (!reduceMotion.matches && items.length) {
  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate);
  update();
}
