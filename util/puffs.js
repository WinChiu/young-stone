// Small puffs of smoke kicked out around a stamped element at the moment of impact.
const coarse = window.matchMedia('(pointer: coarse)').matches;
export function stampPuffs(el, { count = 16, size = 46, reach = 70 } = {}) {
  if (coarse) count = Math.ceil(count * 0.5); // fewer layers to composite on phones
  const r = el.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return;
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const rx = r.width / 2 * 0.92, ry = r.height / 2 * 0.92;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
    const x = cx + Math.cos(ang) * rx, y = cy + Math.sin(ang) * ry;
    const s = size * (0.7 + Math.random() * 0.8);
    const p = document.createElement('i');
    p.style.cssText =
      'position:fixed;z-index:20002;pointer-events:none;border-radius:50%;' + (coarse ? '' : 'filter:blur(7px);') +
      'background:radial-gradient(circle,rgba(235,235,238,.75),rgba(200,200,205,.35) 55%,rgba(200,200,205,0) 72%);' +
      `left:${x - s / 2}px;top:${y - s / 2}px;width:${s}px;height:${s}px;`;
    document.body.appendChild(p);
    const d = reach * (0.6 + Math.random() * 0.7);
    const dx = Math.cos(ang) * d, dy = Math.sin(ang) * d - 12 * Math.random(); // drift slightly upward
    const a = p.animate(
      [
        { transform: 'translate(0,0) scale(.35)', opacity: 0.85 },
        { transform: `translate(${dx * 0.6}px,${dy * 0.6}px) scale(1)`, opacity: 0.6, offset: 0.4 },
        { transform: `translate(${dx}px,${dy - 18}px) scale(1.7)`, opacity: 0 },
      ],
      { duration: 700 + Math.random() * 500, easing: 'cubic-bezier(.15,.7,.3,1)', fill: 'forwards' }
    );
    a.onfinish = () => p.remove();
  }
}
