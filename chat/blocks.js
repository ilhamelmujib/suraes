// The mark of the chat page, made of blocks as on the home page (assets/home.js), small
// and calm, on a 2D canvas. What it does says what the chat does:
//
//     at rest             the mark, with a light that runs along it
//     waiting for words   the blocks have left the mark and go round
//     words arrive        they are half way back
//     the answer is done  the mark again
//     no connection       the blocks lie loose, without light
//
// One canvas stands in the welcome; one goes with the latest answer. Neither is told to
// a screen reader: the chat says all of this in words.
(() => {
  'use strict';
  const chat = document.querySelector('sx-chat');
  if (!chat) return;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const TAU = Math.PI * 2;

  // the path of assets/mark.svg, as in home.js
  const ARC1 = 19 * 1.5 * Math.PI, ARC2 = 20.5 * 1.5 * Math.PI, PATH = 5 + ARC1 + ARC2;
  const onPath = (s) => {
    if (s < 2.5) return [69, 33.5 - s, 0, -1];
    s -= 2.5;
    if (s < ARC1) { const a = -s / 19; return [50 + 19 * Math.cos(a), 31 + 19 * Math.sin(a), Math.sin(a), -Math.cos(a)]; }
    s -= ARC1;
    if (s < ARC2) { const a = -Math.PI / 2 + s / 20.5; return [50 + 20.5 * Math.cos(a), 70.5 + 20.5 * Math.sin(a), -Math.sin(a), Math.cos(a)]; }
    return [29.5, 70.5 - (s - ARC2), 0, -1];
  };

  // paper-green for the letter, brass for the bars, each from dark to lit
  const LEVELS = 24;
  const shades = [[150, 172, 161], [214, 174, 98]].map((c) => Array.from({ length: LEVELS }, (_, i) => {
    const k = i / (LEVELS - 1), lit = Math.max(0, k - 0.6) / 0.4;
    return `rgb(${c.map((v, n) => Math.round(Math.min(255, v * (0.16 + 0.84 * Math.min(1, k / 0.6)) * (1 - lit) + [255, 236, 190][n] * lit))).join(',')})`;
  }));

  /** The blocks of a mark of `rings` rings of `round` blocks, with bars to match. */
  const build = (rings, round) => {
    const blocks = [];
    const add = (x, y, z, tint, u) => blocks.push({
      x: (x - 50.75) / 50, y: (y - 51.5) / 50, z: z / 50, tint, u, seed: Math.random(), other: Math.random(), px: 0, py: 0, deep: 0, light: 0,
    });
    for (let i = 0; i < rings; i++) {
      const u = (i + 0.5) / rings, [px, py, tx, ty] = onPath(u * PATH);
      for (let k = 0; k < round; k++) { const a = k / round * TAU; add(px - ty * Math.cos(a) * 3, py + tx * Math.cos(a) * 3, Math.sin(a) * 3, 0, u); }
    }
    const slices = Math.round(rings / 8);
    for (const [from, y, long] of [[15, 31, 31], [54, 70.5, 32.5]]) {
      for (let i = 0; i < slices; i++) for (let k = 0; k < round; k++) {
        const u = (i + 0.5) / slices;
        add(from + u * long, y + (k % 3) - 1, Math.floor(k / 3) * 1.4 - 1.4, 1, u);
      }
    }
    return blocks;
  };

  class Mark {
    constructor(name, rings, round, block) {
      this.canvas = document.createElement('canvas');
      this.canvas.className = name;
      this.canvas.setAttribute('aria-hidden', 'true');
      this.pen = this.canvas.getContext('2d');
      this.blocks = build(rings, round);
      this.block = block;
      this.loose = 0; this.fallen = 0; this.run = 0; this.spin = 0;
      this.x = 0; this.y = 0; this.touch = 0;
    }
    /** `loose`: how far the blocks have left the mark; `fallen`: how far they lie about. */
    draw(time, dt, loose, fallen) {
      const c = this.canvas, side = c.clientWidth;
      if (!side || !this.pen) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1), full = Math.round(side * dpr);
      if (c.width !== full) c.width = c.height = full;
      const ease = still ? 1 : 1 - Math.exp(-dt * 3.2);
      this.loose += (loose - this.loose) * ease;
      this.fallen += (fallen - this.fallen) * ease;
      this.touch *= Math.exp(-dt * 1.6);
      this.run += dt * (0.12 + 0.5 * this.loose);
      this.spin += dt * 1.7 * this.loose;
      const sway = still ? -0.3 : 0.42 * Math.sin(time * 0.5) * (1 - this.loose), cy = Math.cos(sway), sy = Math.sin(sway);
      const half = full / 2, scale = full * 0.5, far = 3.6;
      for (const b of this.blocks) {
        // each block has its own moment to leave and to come back
        const k = Math.min(1, Math.max(0, this.loose * 1.5 - b.seed * 0.5)), t = k * k * (3 - 2 * k);
        let x = b.x, y = b.y, z = b.z;
        if (t > 0) {
          // round a leaning ring, near blocks before far ones
          const a = b.u * TAU + b.tint * 1.3 + this.spin * (0.8 + 0.4 * b.other), r = 0.62 + 0.16 * (b.other - 0.5);
          const rx = r * Math.cos(a), rz = r * Math.sin(a), ry = 0.3 * Math.sin(a + 0.7) + 0.12 * (b.seed - 0.5);
          x += (rx - x) * t; y += (ry - y) * t; z += (rz - z) * t;
        }
        if (this.fallen > 0.001) {
          const f = this.fallen;
          x += (b.other - 0.5) * 0.5 * f;
          y += (0.62 + 0.12 * b.seed - y) * f * (0.25 + 0.75 * b.seed);
          z += (b.seed - 0.5) * 0.6 * f;
        }
        const vx = x * cy + z * sy, vz = z * cy - x * sy, near = far / (far - vz);
        b.px = half + vx * near * scale * 0.96; b.py = half + y * near * scale * 0.96; b.deep = vz;
        if (this.touch > 0.01) {
          const dx = b.px - this.x * dpr, dy = b.py - this.y * dpr, d = Math.hypot(dx, dy) + 0.01;
          const push = Math.exp(-(d * d) / (full * full * 0.012)) * this.touch * full * 0.1 * (0.4 + b.other);
          b.px += dx / d * push; b.py += dy / d * push;
        }
        const behind = ((b.u - this.run) % 1 + 1) % 1;
        b.light = (0.42 + 0.16 * Math.max(-1, Math.min(1, vz * (t > 0.5 ? 1.4 : 9)))) * (1 - 0.55 * this.fallen) + 0.55 * Math.exp(-behind * 10) * (1 - this.fallen);
      }
      this.blocks.sort((p, q) => p.deep - q.deep);
      const s = Math.max(1, this.block * full);
      this.pen.clearRect(0, 0, full, full);
      for (const b of this.blocks) {
        this.pen.fillStyle = shades[b.tint][Math.max(0, Math.min(LEVELS - 1, Math.round(b.light * (LEVELS - 1))))];
        this.pen.fillRect(b.px - s / 2, b.py - s / 2, s, s);
      }
    }
  }

  const large = new Mark('sx-mark', 150, 9, 0.0125), small = new Mark('sx-live', 54, 5, 0.042);
  large.canvas.addEventListener('pointermove', (e) => {
    const r = large.canvas.getBoundingClientRect();
    large.x = e.clientX - r.left; large.y = e.clientY - r.top; large.touch = 1;
  });

  // the view draws the welcome and the answers; the marks are put where it has
  const place = () => {
    const empty = chat.querySelector('#empty');
    if (empty && large.canvas.parentNode !== empty) { empty.querySelector('img.mark')?.remove(); empty.prepend(large.canvas); }
    const answers = chat.querySelectorAll('sx-answer'), last = answers[answers.length - 1];
    if (last && last.firstChild !== small.canvas) last.prepend(small.canvas);
  };
  new MutationObserver(place).observe(chat, { childList: true, subtree: true });
  place();

  let before = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - before) / 1000);
    before = now;
    if (!document.hidden) {
      const state = chat.dataset.state, busy = chat.classList.contains('busy');
      const lost = state === 'error' || state === 'nomodel' ? 1 : 0;
      if (large.canvas.isConnected) large.draw(now / 1000, dt, state === 'ready' || lost ? 0 : 0.8, lost);
      if (small.canvas.isConnected) small.draw(now / 1000, dt, !busy ? 0 : small.canvas.parentNode.querySelector('.waiting') ? 1 : 0.55, 0);
    }
    if (still) setTimeout(() => frame(performance.now()), 400);
    else requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
})();
