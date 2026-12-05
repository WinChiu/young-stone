document.addEventListener('DOMContentLoaded', () => {
  const billboard = document.getElementById('billboard');
  if (!billboard) return;

  billboard.classList.remove('hidden');

  // no scrolling while the popup is up (scrollbar stays so the layout never jumps)
  const stop = (e) => {
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const KEYS = new Set([' ', 'PageUp', 'PageDown', 'End', 'Home', 'ArrowUp', 'ArrowDown']);
  const onKey = (e) => KEYS.has(e.key) && stop(e);
  const lockY = window.scrollY;
  const onScroll = () => window.scrollTo(0, lockY);
  const opts = { passive: false, capture: true };
  window.addEventListener('wheel', stop, opts);
  window.addEventListener('touchmove', stop, opts);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('scroll', onScroll);
  const unlock = () => {
    window.removeEventListener('wheel', stop, opts);
    window.removeEventListener('touchmove', stop, opts);
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('scroll', onScroll);
  };

  const closeBillboard = () => {
    unlock();
    billboard.style.opacity = '0';
    billboard.style.pointerEvents = 'none';
    setTimeout(() => billboard.remove(), 300);
  };

  const closeButton = billboard.querySelector('.billboard-close');
  closeButton?.addEventListener('click', (e) => {
    e.stopPropagation();
    closeBillboard();
  });

  billboard.addEventListener('click', (e) => {
    if (e.target === billboard) {
      closeBillboard();
    }
  });

  const bottomBar = document.getElementById('franchise-bottom-bar');
  const bottomBarClose = bottomBar?.querySelector('.franchise-bottom-close');
  bottomBarClose?.addEventListener('click', () => {
    bottomBar.remove();
  });
});
