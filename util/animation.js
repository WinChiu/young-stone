import { stampPuffs } from './puffs.js';
import { rollReveal } from './roller.js?v=6';
// Unified entrance system: three rough "American" moves — slam, rise, brush.
// Elements start paused on their first keyframe; once the loader is gone AND
// the element is on screen, `is-in` lets the CSS animation run.
const targets = document.querySelectorAll(
  ':is(.ys-slam, .ys-rise, .ys-brush, .ys-stamp, .ys-push):not([data-late])'
);
// franchise popup + bottom bar enter only after the page elements have come in
const late = document.querySelectorAll('[data-late]');
// feature photos get printed by a paint roller
const rolls = [...document.querySelectorAll('.ys-feature-bg')];
rolls.forEach((el) => el.classList.add('ys-roll'));
function showLate() {
  document.documentElement.classList.add('ys-popup');
  late.forEach((el) => el.classList.add('is-in'));
}
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function start() {
  setTimeout(showLate, reduce ? 0 : 1900);
  if (reduce) {
    targets.forEach((el) => el.classList.add('is-in'));
    rolls.forEach((el) => el.classList.add('is-in'));
    return;
  }
  // Rect-based check (IntersectionObserver ignores elements hidden by their own clip-path).
  let pending = [...targets, ...rolls];
  const check = (again = true) => {
    const vh = window.innerHeight;
    const before = pending.length;
    pending = pending.filter((el) => {
      // badges stamp only after their feature's text has risen in
      if (el.dataset.after) {
        const dep = el.closest('.ys-feature')?.querySelector(el.dataset.after);
        if (dep && !dep.classList.contains('is-in')) return true;
        el.classList.add('is-in');
        const small = el.offsetWidth < 220;
        setTimeout(
          () => stampPuffs(el, small ? { count: 12, size: 26, reach: 36 } : { count: 22, size: 60, reach: 80 }),
          380 + (parseFloat(el.style.getPropertyValue('--i')) || 0) * 130
        );
        return false;
      }
      // a feature's top and bottom divider lines are revealed together, when the feature itself comes into view
      if (el.classList.contains('ys-divider')) {
        const nb = [el.previousElementSibling, el.nextElementSibling].filter((n) => n && n.classList.contains('ys-feature'));
        if (nb.length) {
          if (Math.min(...nb.map((n) => n.getBoundingClientRect().top)) < vh * 0.8) {
            el.classList.add('is-in');
            return false;
          }
          return true;
        }
      }
      const r = el.getBoundingClientRect();
      const fixed = getComputedStyle(el).position === 'fixed';
      if (el.classList.contains('ys-roll')) {
        if (r.top < vh * 0.58) {
          rollReveal(el);
          return false;
        }
        return true;
      }
      if (fixed || r.top < vh * 0.8) {
        el.classList.add('is-in');
        if (el.classList.contains('ys-stamp')) {
          const w = el.offsetWidth; // small badges get smaller, tighter puffs
          const small = w < 220;
          setTimeout(() => stampPuffs(el, small ? { count: 12, size: 26, reach: 36 } : { count: 22, size: 60, reach: 80 }), 380 + (parseFloat(el.style.getPropertyValue('--i')) || 0) * 130);
        }
        return false;
      }
      return true;
    });
    if (again && pending.length !== before) check(false); // a badge may have been waiting on text that just came in
  };
  window.addEventListener('scroll', () => check(), { passive: true });
  window.addEventListener('resize', () => check());
  check();
}

const root = document.documentElement;
if (!document.getElementById('page-loader') || root.classList.contains('ys-ready')) {
  start();
} else {
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    root.classList.add("ys-ready");
    start();
  };
  window.addEventListener('ys-ready', go, { once: true });
  setTimeout(go, 20000); // safety net
}
