// Inertial smooth wheel scrolling (mouse wheel only; touch, keyboard, scrollbar stay native).
// Window scroll position stays real, so parallax / entrance checks keep working.
const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = window.matchMedia('(pointer: fine)').matches;

if (!reduce && fine) {
  const root = document.documentElement;
  const max = () => root.scrollHeight - window.innerHeight;
  let target = window.scrollY;
  let current = window.scrollY;
  let raf = 0;

  const tick = () => {
    current += (target - current) * 0.11;
    if (Math.abs(target - current) < 0.4) current = target;
    window.scrollTo(0, current);
    raf = current === target ? 0 : requestAnimationFrame(tick);
  };

  window.addEventListener(
    'wheel',
    (e) => {
      if (e.ctrlKey || e.defaultPrevented) return; // pinch-zoom / handled elsewhere
      // let inner scrollers (if any) scroll themselves
      for (let n = e.target; n && n !== document.body; n = n.parentElement) {
        const o = getComputedStyle(n).overflowY;
        if ((o === 'auto' || o === 'scroll') && n.scrollHeight > n.clientHeight) return;
      }
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? window.innerHeight : 1;
      target = Math.max(0, Math.min(max(), target + e.deltaY * unit));
      if (!raf) {
        current = window.scrollY;
        raf = requestAnimationFrame(tick);
      }
    },
    { passive: false }
  );

  // keep in sync when something else scrolls (keyboard, anchors, scrollbar drag)
  window.addEventListener(
    'scroll',
    () => {
      if (raf && Math.abs(window.scrollY - current) < 3) return; // our own scrollTo
      target = current = window.scrollY;
    },
    { passive: true }
  );
  window.addEventListener('resize', () => {
    target = Math.min(target, max());
  });
}
