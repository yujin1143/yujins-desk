/* ==========================================================================
   YUJIN's Desk v5 — Pixel Tile Confetti Burst (Celebrations Only!)
   Fires cleanly on Personal Best GPA or All-Clear Milestones.
   Never blocks clicks (`pointer-events: none`), honors Reduce Motion.
   ========================================================================== */

export function launchPixelConfetti({ colors = ['#ecb44a', '#67d494', '#6abcf6', '#f48eae', '#fff5d6'], count = 42, reduceMotion = false } = {}) {
  if (reduceMotion || typeof document === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'yd-confetti-canvas';
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  if (!ctx) { canvas.remove(); return; }

  const cx = canvas.width * 0.5;
  const cy = Math.min(260, canvas.height * 0.34);

  const tiles = Array.from({ length: count }, (_, i) => {
    const ang = -Math.PI * 0.85 + Math.random() * Math.PI * 0.7;
    const spd = 4.5 + Math.random() * 7.5;
    return {
      x: cx + (Math.random() - 0.5) * 90,
      y: cy + (Math.random() - 0.5) * 30,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 2.5,
      size: 5 + (i % 3) * 2,
      color: colors[i % colors.length],
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.25,
      alpha: 1,
    };
  });

  const start = performance.now();
  function tick(now) {
    const elapsed = now - start;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = false;
    for (const p of tiles) {
      p.vy += 0.24;
      p.vx *= 0.99;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vr;
      p.alpha = Math.max(0, 1 - elapsed / 1350);
      if (p.alpha > 0.02 && p.y < canvas.height + 20) {
        alive = true;
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(Math.round(p.x), Math.round(p.y));
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        ctx.restore();
      }
    }
    if (alive && elapsed < 1450) {
      requestAnimationFrame(tick);
    } else {
      canvas.remove();
    }
  }
  requestAnimationFrame(tick);
}
