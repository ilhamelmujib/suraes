// The stage of the home page: 4,096 blocks, drawn with WebGL2 and no library.
//
// The same blocks form every scene. An element with `data-scene` is an act; as the
// page scrolls from one act to the next, each block flies from its place in one
// formation to its place in the other, so none appears and none is lost. The two
// lines of the page are plain HTML above the canvas, and `.tagline` learns which act
// is on (`data-act`), so that the style sheet can light the line the scene is about.
//
//     data-scene   the formation of the act (0 mark, 1 stream, 2 forms, 3 field,
//                  4 mark again, 5 targets)
//     data-side    where the scene stands: left, right, center, or a number from
//                  -1 (the left edge) to 1 (the right edge)
//     data-dim     how bright the scene is, 0 to 1
//     data-lift    how far above the middle the scene stands, in half windows
//     data-pace    how fast the scene runs, 1 if not said: less behind things to read
//     data-name    the name of the act in the readout
(() => {
  "use strict";

  const canvas = document.getElementById("stage");
  if (!canvas) return;
  const root = document.documentElement;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // What happens on the stage, told to whoever listens (sound.js): an act that is
  // reached, the figures of the race while they run, a bar that ends, a form that changes, a sign that is lit.
  const tell = (what, more) => root.dispatchEvent(new CustomEvent("stage", { detail: { what, ...more } }));

  // The header steps aside on the way down the page and comes back on the way up.
  const header = document.querySelector("header.site");
  if (header) {
    let before = window.scrollY;
    window.addEventListener("scroll", () => {
      const y = window.scrollY;
      header.classList.toggle("over", y > 24);
      root.classList.toggle("moved", y > 24);
      if (Math.abs(y - before) > 6) header.classList.toggle("hide", y > before && y > 240);
      before = y;
    }, { passive: true });
  }

  // The benchmark board. The page carries the measured times (`data-race`, written by
  // tools/benchpage.sur); here they become one large figure, the time of the fastest
  // language, and under it a bar for every language, the fastest first and in brass,
  // the others each with how many times longer they took. `board.run()` plays it.
  const board = document.querySelector(".race[data-race]");
  if (board) {
    const data = JSON.parse(board.dataset.race), names = Object.keys(data);
    const text = (t) => { const ms = t * 1000; return ms >= 1000 ? [t.toFixed(2), "s"] : [ms < 10 ? ms.toFixed(2) : ms.toFixed(1), "ms"]; };
    board.classList.add("board");
    board.innerHTML = '<div class="board-pick"><div class="board-tabs" role="group" aria-label="Program"></div><p class="board-about"></p></div>' +
      '<div class="board-first"><b></b><i></i></div><div class="board-rest"></div>';
    const tabs = board.querySelector(".board-tabs"), about = board.querySelector(".board-about");
    const first = board.querySelector(".board-first"), rest = board.querySelector(".board-rest");
    // the chosen program is marked by one brass pill that slides from tab to tab
    const pill = tabs.appendChild(document.createElement("i"));
    // Left alone, the board goes on to the next program as soon as the last bar is in
    // (after the beat its figure takes to show), for as long as the page rests on its act.
    let bench = names[0], playing = 0, onward = !reduce, next = 0;
    const act = board.closest("[data-scene]");
    const mark = () => {
      const on = Array.from(tabs.querySelectorAll("button")).find((b) => b.textContent === bench);
      // the tabs may stand in two rows on a narrow screen, so the pill goes down too
      if (on) { pill.style.width = on.offsetWidth + "px"; pill.style.height = on.offsetHeight + "px"; pill.style.transform = "translate(" + on.offsetLeft + "px," + on.offsetTop + "px)"; }
    };
    window.addEventListener("resize", mark);
    for (const name of names) {
      const b = tabs.appendChild(document.createElement("button"));
      b.type = "button"; b.textContent = name;
      // a program chosen by hand stays: the board stops going on by itself
      b.addEventListener("click", () => { bench = name; onward = false; board.run(); });
    }
    board.run = () => {
      cancelAnimationFrame(playing);
      clearTimeout(next);
      tabs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.textContent === bench)));
      mark();
      about.textContent = data[bench].about;
      if (!reduce && act && act.classList.contains("here")) tell("program", { n: names.indexOf(bench) });
      const times = data[bench].times.slice().sort((a, b) => a[1] - b[1]);
      const best = times[0][1], slowest = times[times.length - 1][1];
      first.querySelector("i").textContent = text(best)[1];
      // the rows are made once and filled again for every program, so that nothing on
      // the board is taken away and put back, and its height never moves
      while (rest.children.length < times.length) {
        rest.appendChild(document.createElement("div")).innerHTML = "<span></span><u><i></i></u><em></em><b></b>";
      }
      while (rest.children.length > times.length) rest.lastChild.remove();
      // every language has a bar that runs the whole way, in a time that follows its
      // measured time (eased, so that the slowest is not a minute long); the fastest
      // is the first row, in brass, and it is there first
      const rows = times.map(([name, t], n) => {
        const row = rest.children[n];
        row.className = "board-row" + (n === 0 ? " us" : "");
        row.firstChild.textContent = name;
        row.querySelector("u i").style.width = "0%";
        row.querySelector("b").textContent = n === 0 ? "1st" : "";
        const share = Math.log(t / best) / Math.log(slowest / best);
        return { row, t, bar: row.querySelector("u i"), clock: row.querySelector("em"), times: row.querySelector("b"),
          lasts: 1000 + 2400 * (isFinite(share) ? share : 0) };
      });
      const figure = first.querySelector("b"), firstLasts = 1000, t0 = performance.now();
      const show = (now) => {
        const dt = reduce ? 1e9 : now - t0;
        const k = Math.min(1, dt / firstLasts);
        figure.textContent = text(best * (1 - Math.pow(1 - k, 3)))[0];
        first.classList.toggle("done", k === 1);
        let going = k < 1;
        for (const r of rows) {
          const q = Math.min(1, dt / r.lasts), [n, unit] = text(r.t * q);
          r.bar.style.width = 100 * q + "%";
          r.clock.textContent = n + " " + unit;
          if (q === 1 && !r.row.classList.contains("done")) {
            r.row.classList.add("done");
            if (!reduce && act && act.classList.contains("here")) tell("row", { n: rows.indexOf(r) });
            const x = r.t / best;
            // a near tie is told to the hundredth, so that it does not read as "1.0×"
            r.times.textContent = r.t === best ? "1st" : (x < 1.1 ? x.toFixed(2) : x < 10 ? x.toFixed(1) : Math.round(x)) + "×";
          }
          going = going || q < 1;
        }
        if (going && !reduce && act && act.classList.contains("here")) tell("count", { first: k, left: rows.filter((r) => dt < r.lasts).length / rows.length });
        if (going) playing = requestAnimationFrame(show);
        else if (onward) next = setTimeout(() => {
          if (!onward || !act || !act.classList.contains("here")) return;
          bench = names[(names.indexOf(bench) + 1) % names.length];
          board.run();
        }, 700);
      };
      playing = requestAnimationFrame(show);
    };
    board.run();
  }

  const acts = Array.from(document.querySelectorAll("[data-scene]"));
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!gl || acts.length < 2) { root.classList.add("no-gl"); return; }

  const N = 4096;
  const TAU = Math.PI * 2;

  // One seed, so that the page looks the same on every visit.
  let seed = 0x5eed5;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const shuffled = () => {
    const p = Array.from({ length: N }, (_, i) => i);
    for (let i = N - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [p[i], p[j]] = [p[j], p[i]];
    }
    return p;
  };

  // A formation is 8 numbers a block: x, y, z, edge, tint, a parameter of the scene,
  // and two spare. `order` says which block takes which place.
  const formation = (place, order) => {
    const d = new Float32Array(N * 8);
    for (let i = 0; i < N; i++) d.set(place(i), (order ? order[i] : i) * 8);
    return d;
  };

  // The mark of Suraes, as in assets/mark.svg: one ribbon through two circles of radius 1,
  // with a straight bridge between them. Half the bridge, half the ribbon, and how large
  // a radius is on the stage:
  const BRIDGE = 0.55, RIBBON = 0.355, UNIT = 0.6;
  const ARC = 1.5 * Math.PI, PATH = 2 * ARC + 2 * BRIDGE;
  // a place on the path, `s` from its upper end, and the way across it
  const onPath = (s) => {
    if (s < ARC) return [-BRIDGE + Math.cos(s), 1 + Math.sin(s), Math.cos(s), Math.sin(s)];
    if (s < ARC + 2 * BRIDGE) return [s - ARC - BRIDGE, 0, 0, -1];
    const a = PATH - s;
    return [BRIDGE - Math.cos(a), -1 - Math.sin(a), -Math.cos(a), -Math.sin(a)];
  };
  // is a point inside the letter? One half is tested, the other is its half turn
  const inHook = (x, y) => {
    if (Math.abs(x) <= BRIDGE && Math.abs(y) <= RIBBON) return true;
    const qx = x + BRIDGE, qy = y - 1;
    return !(qx > 0 && qy < 0) && Math.abs(Math.hypot(qx, qy) - 1) <= RIBBON;
  };
  const inMark = (x, y) => inHook(x, y) || inHook(-x, -y);
  // two layers of blocks: 204 along the ribbon, 10 across it
  const mark = formation((i) => {
    const n = i % 4080, layer = n >= 2040 ? 1 : 0, k = n % 2040, u = (Math.floor(k / 10) + 0.5) / 204;
    const [x, y, nx, ny] = onPath(u * PATH), w = ((k % 10 + 0.5) / 5 - 1) * (RIBBON - 0.02) * (u * PATH > ARC ? -1 : 1);
    return [(x + nx * w) * UNIT, (y + ny * w) * UNIT, -0.02 - layer * 0.05, 0.037, 3, u, 0, 0];
  });

  // The hot path: a tunnel of streaks that runs toward the eye.
  const stream = formation(() => {
    const r = 1.15 + 3.1 * Math.sqrt(rand()), a = rand() * TAU;
    return [r * Math.cos(a), r * Math.sin(a), rand() * 16, 0.016, rand() < 0.24 ? 1 : 0, rand(), 0, 0];
  }, shuffled());

  // The forms: one body of blocks that the shader reshapes, a ring, then a tower, then
  // a sphere (the shader's `form`). A block keeps two numbers, how far down the body
  // it is and how far around it; here it stands on the ring, where an act finds it.
  const forms = formation((i) => {
    const u = (i + 0.5) / N, v = (i * 0.61803398875) % 1;
    return [1.5 * Math.cos(v * TAU), (0.5 - u) * 0.5, 1.5 * Math.sin(v * TAU), 0.026, rand() < 0.12 ? 1 : 0, u, v, 0];
  });

  // The targets: seven signs made of the 4,096 blocks. The mark of Suraes stands in the
  // middle, in brass (514 blocks); the shader sends the other six round it (597 blocks
  // each), one for each name in the page's `.orbit` list, in the same order. A sign is
  // a flat picture, drawn here as a test "is this point inside", two blocks thick.
  const ORBIT = 4.0, ORBIT_PACE = 0.1, AROUND = 6, EACH = 597, MIDDLE = N - AROUND * EACH;
  const disc = (x, y, cx, cy, r) => (x - cx) * (x - cx) + (y - cy) * (y - cy) < r * r;
  const oval = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1;
  // an apple, with its leaf and its bite
  const apple = (x, y) => (disc(x, y, 0.3, 0.5, 0.36) && disc(x, y, -0.04, 0.86, 0.36)) ||
    ((oval(x, y, -0.3, -0.24, 0.5, 0.62) || oval(x, y, 0.3, -0.24, 0.5, 0.62)) && !disc(x, y, 0.96, -0.1, 0.44) && !disc(x, y, 0, 0.56, 0.2) && !disc(x, y, 0, -1.02, 0.2));
  const SIGNS = [
    // Suraes: its own mark
    (x, y) => inMark(x * 2.4, y * 2.4),
    // AI: a large spark and a small one
    (x, y) => Math.sqrt(Math.abs(x + 0.12) / 0.82) + Math.sqrt(Math.abs(y + 0.12) / 0.82) < 1 ||
      Math.sqrt(Math.abs(x - 0.68) / 0.3) + Math.sqrt(Math.abs(y - 0.68) / 0.3) < 1,
    // macOS and iOS: the apple
    apple,
    // Windows: four panes
    (x, y) => Math.abs(x) > 0.055 && Math.abs(y) > 0.055 && Math.abs(x) < 0.9 && Math.abs(y) < 0.9,
    // Linux: a penguin, its belly and eyes left open
    (x, y) => oval(x, y, -0.36, -0.9, 0.32, 0.11) || oval(x, y, 0.36, -0.9, 0.32, 0.11) ||
      ((oval(x, y, 0, -0.22, 0.66, 0.72) || disc(x, y, 0, 0.52, 0.4)) && !oval(x, y, 0, -0.3, 0.38, 0.5) && !disc(x, y, -0.14, 0.6, 0.075) && !disc(x, y, 0.14, 0.6, 0.075)),
    // Android: the head with its two feelers and eyes, and the body under it
    (x, y) => (disc(x, y, 0, -0.02, 0.74) && y > -0.02 && !disc(x, y, -0.32, 0.3, 0.075) && !disc(x, y, 0.32, 0.3, 0.075)) ||
      (Math.abs(x) < 0.74 && y < -0.12 && y > -0.92) ||
      (y > 0.6 && y < 0.95 && Math.abs(Math.abs(x) - 0.42 - (y - 0.6) * 0.5) < 0.05),
    // Web: a globe, with its lines
    (x, y) => { const r = Math.hypot(x, y); return Math.abs(r - 0.86) < 0.065 || (r < 0.86 && (Math.abs(y) < 0.045 || Math.abs(x) < 0.045 || Math.abs(Math.abs(y) - 0.46) < 0.04 || Math.abs(Math.hypot(x / 0.5, y / 0.86) - 1) < 0.1)); },
  ];
  // the cells of each sign, on the finest grid that leaves it two blocks thick
  const signs = SIGNS.map((inside, n) => {
    const blocks = n === 0 ? MIDDLE : EACH;
    for (let g = 44; g > 6; g--) {
      const cells = [];
      for (let gy = 0; gy < g; gy++) for (let gx = 0; gx < g; gx++) {
        const x = (gx + 0.5) / g * 2 - 1, y = 1 - (gy + 0.5) / g * 2;
        if (inside(x, y)) cells.push([x, y]);
      }
      if (cells.length * 2 <= blocks) return { cells, step: 1.5 / g };
    }
  });
  const targets = formation((i) => {
    const n = i < MIDDLE ? 0 : 1 + Math.floor((i - MIDDLE) / EACH), k = n === 0 ? i : (i - MIDDLE) % EACH, { cells, step } = signs[n];
    // blocks beyond the two whole layers hide inside the front one
    const [x, y] = cells[k % cells.length], layer = k < cells.length * 2 ? Math.floor(k / cells.length) : 0;
    return [x * 0.75, y * 0.75, (0.5 - layer) * step, step * 0.8, n === 0 ? 3 : 0, n - 1, 0, 0];
  });

  // The field: the blocks at rest, far apart, behind the long sections.
  const field = formation(() => {
    const t = rand();
    return [(rand() - 0.5) * 17, (rand() - 0.5) * 9, (rand() - 0.5) * 9, 0.02 + 0.05 * rand() * rand(), t < 0.16 ? 1 : t < 0.3 ? 2 : 0, rand(), 0, 0];
  }, shuffled());

  // What each scene is made of and how the eye stands: turn (yaw, with a slow sway or
  // a slow spin), tilt, and distance.
  const SCENES = [
    { data: mark, yaw: -0.05, sway: 0.03, spin: 0, tilt: 0, dist: 7.4, still: 0.6 },
    { data: stream, yaw: 0, sway: 0.05, spin: 0, tilt: 0, dist: 4 },
    { data: forms, yaw: 0.3, sway: 0, spin: 0.14, tilt: 0.3, dist: 8.2 },
    { data: field, yaw: 0, sway: 0, spin: 0.015, tilt: 0, dist: 6 },
    { data: mark, yaw: 0, sway: 0.03, spin: 0, tilt: 0, dist: 10.8, still: 0.6 },
    { data: targets, yaw: 0, sway: 0.07, spin: 0, tilt: 0.2, dist: 12.4, steep: 0.44, far: 1.3 },
  ];
  for (const a of acts) {
    a.kind = Math.min(SCENES.length - 1, Number(a.dataset.scene) || 0);
    a.side = a.dataset.side === "right" ? 0.44 : a.dataset.side === "left" ? -0.44 : Number(a.dataset.side) || 0;
    a.dim = a.dataset.dim ? Number(a.dataset.dim) : 1;
    a.lift = Number(a.dataset.lift) || 0;
    a.pace = Number(a.dataset.pace) || 1;
    // on a narrow screen the scenes of the journey stand above its lines
    a.up = a.closest(".journey") ? 0.34 : a.lift * 1.3;
  }

  // ---- shaders ----

  // the third colour of the brand, beside ink and paper (docs/design/logo.md)
  const ACCENT = "const vec3 ACCENT = vec3(0.925, 0.933, 0.937);";

  const BLOCK_VS = `#version 300 es
  layout(location=0) in vec3 aPos;
  layout(location=1) in vec3 aNrm;
  layout(location=2) in vec4 aA0;
  layout(location=3) in vec4 aB0;
  layout(location=4) in vec4 aA1;
  layout(location=5) in vec4 aB1;
  layout(location=6) in vec4 aSeed;
  uniform mat4 uProj, uView;
  uniform float uT, uTime, uTime0, uTime1, uShift, uTouch, uAspect, uRun;
  uniform vec2 uPointer, uRush;
  uniform float uScroll;
  uniform int uK0, uK1;
  out vec3 vNrm, vCol;
  out float vGlow, vDepth, vLoose;

  // loose says how far the pointer may break the body apart: not at all where the
  // blocks are drawn out into streaks
  struct Block { vec3 p; vec3 size; float glow; float spin; vec3 col; float loose; };

  ${ACCENT}
  // 0 grey, 1 the accent, 2 a lighter grey, 3 paper
  vec3 tintOf(float t) {
    return t > 2.5 ? vec3(1.24, 1.25, 1.26) : t > 1.5 ? vec3(0.56, 0.60, 0.64) : t > 0.5 ? ACCENT : vec3(0.40, 0.43, 0.46);
  }

  // A place on one of the three forms. On all of them u runs from the top to the
  // foot and v goes round the upright axis, so a block that changes form keeps its
  // side and its height in the order: it only moves in or out, and up or down.
  vec3 form(int n, float u, float v) {
    float a = v * 6.2831853;
    if (n == 0) {
      // the ring: a low, wide band
      return vec3(1.5 * cos(a), (0.5 - u) * 0.5, 1.5 * sin(a));
    }
    if (n == 1) {
      // the tower: a square column that turns as it rises
      float y = (0.5 - u) * 2.9, t = a + y * 0.9;
      float r = 0.58 / max(abs(cos(a)), abs(sin(a)));
      return vec3(r * cos(t), y, r * sin(t));
    }
    float y = 1.0 - 2.0 * u, r = sqrt(max(0.0, 1.0 - y * y));
    return 1.25 * vec3(r * cos(a), y, r * sin(a));
  }

  // Where a block stands in scene k at this moment, and how it looks.
  Block place(int k, vec4 a, vec4 b, vec4 sd, float tm) {
    Block o;
    o.p = a.xyz; o.size = vec3(a.w); o.glow = 0.0; o.spin = 0.0; o.col = tintOf(b.x); o.loose = 1.0;
    if (k == 0 || k == 4) {
      // a light runs along the letter and along each bar
      float d = fract(b.y - uRun);
      o.glow = exp(-d * 9.0) * 0.5;
    } else if (k == 1) {
      // The stream stands still when its act arrives, then gathers speed: the streaks
      // grow longer as it does, the whole tunnel turns slowly, and the far end, where
      // they all meet, is the brightest.
      float pace = 1.0 - exp(-tm * 0.8), gone = tm - pace / 0.8;
      float roll = tm * 0.035, c = cos(roll), s = sin(roll);
      o.p.xy = mat2(c, -s, s, c) * a.xy;
      o.p.z = mod(a.z + gone * (2.5 + 5.0 * sd.x), 16.0) - 13.5;
      o.size.z *= mix(5.0, 40.0, pace);
      o.glow = 0.16 + 0.5 * clamp(-o.p.z / 13.5, 0.0, 1.0) * pace;
      o.loose = 0.0;
    } else if (k == 2) {
      // ring, tower, sphere, and round again; the change runs along the body. The
      // act opens on the ring as it begins to rise, not on a form at rest.
      float s = fract(tm * 0.045 + 0.105) * 3.0;
      int n = int(floor(s));
      // the change starts at the top and reaches the foot just as the next form is due
      float f = clamp((fract(s) - 0.3) / 0.7 * 1.6 - b.y * 0.6, 0.0, 1.0);
      f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
      o.p = mix(form(n, b.y, b.z), form(n == 2 ? 0 : n + 1, b.y, b.z), f);
      o.glow = 0.4 * exp(-fract(b.y - tm * 0.06) * 7.0) + 0.3 * sin(f * 3.14159265);
    } else if (k == 5) {
      // every sign faces the eye and sways a little; the six go round the one in
      // the middle, and each in its turn is lit
      float own = 0.32 * sin(tm * 0.5 + b.y * 1.3), c = cos(own), s = sin(own);
      o.p.xz = mat2(c, -s, s, c) * a.xz;
      if (b.y > -0.5) {
        float round = 1.5707963 + b.y / 6.0 * 6.2831853 + tm * 0.1;
        o.p += 4.0 * vec3(cos(round), 0.0, sin(round));
        float lit = 1.0 - smoothstep(0.0, 0.7, abs(mod(tm * 0.4 - b.y + 3.0, 6.0) - 3.0));
        o.glow = lit * 0.3;
        o.col = mix(o.col, ACCENT, lit);
      } else {
        o.glow = 0.22 + 0.1 * sin(tm * 1.3);
      }
    } else {
      o.p += 0.3 * sin(tm * vec3(0.19, 0.16, 0.22) + sd.xyz * 40.0);
      o.spin = 1.0;
      o.glow = 0.12 * step(0.5, b.x);
    }
    return o;
  }

  vec3 turn(vec3 v, vec3 k, float a) {
    float c = cos(a), s = sin(a);
    return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c);
  }

  void main() {
    // every block leaves a little later than the one before it
    float t = clamp(uT * 1.55 - aSeed.w * 0.55, 0.0, 1.0);
    t = t * t * (3.0 - 2.0 * t);
    Block A = place(uK0, aA0, aB0, aSeed, uTime0), B = place(uK1, aA1, aB1, aSeed, uTime1);
    float fly = sin(t * 3.14159265);
    vec3 axis = normalize(aSeed.xyz - 0.5 + 1e-4);
    vec3 p = mix(A.p, B.p, t) + axis * fly * 0.9;
    float sw = fly * (aSeed.x - 0.5) * 2.2, c = cos(sw), s = sin(sw);
    p.xz = mat2(c, -s, s, c) * p.xz;
    float spin = mix(A.spin, B.spin, t) * uTime * (0.2 + 0.6 * aSeed.y) + fly * 7.0 * (aSeed.z - 0.5);
    // in flight every block is a plain cube again
    vec3 size = mix(mix(A.size, B.size, t), vec3(mix(aA0.w, aA1.w, t)), fly);
    // The pointer breaks the body apart. The blocks under it come loose, each on its
    // own way out and toward the eye, tumbling, the faster the pointer the further;
    // behind the pointer they find their places again.
    vec4 mv = uView * vec4(p, 1.0);
    vec4 at = uProj * mv;
    vec2 away = (at.xy / at.w + vec2(uShift, 0.0) - uPointer) * vec2(uAspect, 1.0);
    float near = exp(-dot(away, away) / 0.05) * uTouch * mix(A.loose, B.loose, t);
    near = near * near * (3.0 - 2.0 * near);
    float rush = near * (0.75 + 0.45 * min(length(uRush), 2.4));
    vec3 out3 = normalize(vec3(normalize(away + 1e-5) * 0.9, 0.5) + (aSeed.xyz - 0.5) * 2.2);
    mv.xyz += out3 * rush * (0.25 + 0.75 * aSeed.w) * 0.8;
    vec3 local = turn(aPos * size, axis, spin + rush * 9.0 * (aSeed.y - 0.5));
    // The scroll is felt at once: while the page moves, each block hangs back by its
    // own amount and is drawn out along the way, and settles when the page rests.
    vec3 seen = mat3(uView) * local;
    seen.y *= 1.0 + abs(uScroll) * 1.1 * (1.0 - fly);
    mv.y += uScroll * (aSeed.w - 0.5) * 0.32;
    mv.xyz += seen;
    gl_Position = uProj * mv;
    gl_Position.x += uShift * gl_Position.w;
    vNrm = mat3(uView) * turn(aNrm, axis, spin + rush * 9.0 * (aSeed.y - 0.5));
    vCol = mix(mix(A.col, B.col, t), ACCENT, near * 0.35);
    vGlow = mix(A.glow, B.glow, t) * (1.0 - fly) + fly * 0.1 + near * 0.08 + abs(uScroll) * 0.06;
    vDepth = -mv.z;
    vLoose = smoothstep(0.08, 0.13, near);
  }`;

  const BLOCK_FS = `#version 300 es
  precision highp float;
  in vec3 vNrm, vCol;
  in float vGlow, vDepth, vLoose;
  uniform vec2 uFog;
  out vec4 frag;
  void main() {
    vec3 n = normalize(vNrm);
    float key = max(dot(n, normalize(vec3(0.45, 0.8, 0.55))), 0.0);
    float fill = max(dot(n, normalize(vec3(-0.7, 0.1, 0.4))), 0.0);
    vec3 c = vCol * (0.1 + 0.8 * key + 0.22 * fill);
    c += mix(vCol, vec3(1.0, 1.0, 1.0), 0.7) * vGlow * 1.2;
    c *= 1.0 - smoothstep(uFog.x, uFog.y, vDepth);
    // nothing stands right in front of the eye: a block fades as it comes that near
    c *= smoothstep(0.5, 2.8, vDepth);
    // how loose the block is: the last pass draws the loose ones over the solid letter
    frag = vec4(c, vLoose);
  }`;

  const SCREEN_VS = `#version 300 es
  out vec2 vUv;
  void main() {
    vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
    vUv = p;
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
  }`;

  // what is bright enough to glow
  const BRIGHT_FS = `#version 300 es
  precision highp float;
  in vec2 vUv; uniform sampler2D uTex; out vec4 frag;
  void main() {
    vec3 c = texture(uTex, vUv).rgb;
    frag = vec4(c * smoothstep(0.55, 1.0, max(c.r, max(c.g, c.b))), 1.0);
  }`;

  const BLUR_FS = `#version 300 es
  precision highp float;
  in vec2 vUv; uniform sampler2D uTex; uniform vec2 uStep; out vec4 frag;
  void main() {
    vec3 c = texture(uTex, vUv).rgb * 0.227027;
    c += (texture(uTex, vUv + uStep * 1.384615).rgb + texture(uTex, vUv - uStep * 1.384615).rgb) * 0.316216;
    c += (texture(uTex, vUv + uStep * 3.230769).rgb + texture(uTex, vUv - uStep * 3.230769).rgb) * 0.070270;
    frag = vec4(c, 1.0);
  }`;

  // the ground, the scene, its glow, a vignette and a little grain
  const FINAL_FS = `#version 300 es
  precision highp float;
  in vec2 vUv;
  ${ACCENT}
  uniform sampler2D uScene, uGlow;
  uniform vec2 uRes;
  uniform float uDim, uShift, uTime;
  // the floor under a scene: where the eye stands, how it is turned, how wide it sees,
  // how much of the floor is there; then the floor itself: how far under the middle it
  // lies, which ring is the bright one, how many spokes, and how far they have turned
  uniform vec3 uEye;
  uniform mat3 uTurn;
  uniform vec2 uLens;
  uniform float uRound, uFloor;
  uniform vec3 uPlan;
  // the light behind the last mark: how much of it, how high it stands, how large
  uniform float uHalo, uHaloTime, uLift, uHaloSize;
  // the light at the far end of the stream
  uniform float uCore;
  // The letter as a solid thing: a drawing of it under eight lamps that stand round it
  // (assets/mark-light.webp, made by tools/mark), of which the two nearest to the lamp are
  // mixed. uLamp: where the lamp is, 0 to 8; uSolid: how much of the letter is there.
  uniform sampler2D uMark;
  uniform float uLamp, uSolid, uTouch;
  uniform vec2 uPointer;
  out vec4 frag;
  // how far a point is outside the letter, in radii of its circles
  float hook(vec2 p) {
    vec2 q = p - vec2(-0.55, 1.0);
    float ring = abs(length(q) - 1.0) - 0.355;
    if (q.x > 0.0 && q.y < 0.0) {
      vec2 e = vec2(abs(q.x - 1.0) - 0.355, -0.02 - q.y);
      ring = min(max(e.x, e.y), 0.0) + length(max(e, 0.0));
    }
    return min(ring, length(vec2(p.x - clamp(p.x, -0.55, 0.55), p.y)) - 0.355);
  }
  float under(vec2 at, float n) {
    vec2 tile = vec2(mod(n, 4.0), floor(mod(n, 8.0) / 4.0));
    return texture(uMark, (tile + clamp(at, 0.003, 0.997)) / vec2(4.0, 2.0)).r;
  }
  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  void main() {
    vec2 q = vUv - vec2(0.5 + uShift * 0.5, 0.52);
    q.x *= uRes.x / uRes.y;
    vec3 ground = vec3(0.030, 0.034, 0.038) + vec3(0.040, 0.045, 0.050) * exp(-dot(q, q) * 3.2) * uDim;
    // A floor a little under the scene, found by following the eye's ray down to it:
    // fine rings round the middle, one of them a little brighter, and spokes that turn
    // with the scene if it has any. All of it fades with distance.
    if (uFloor > 0.001) {
      vec3 ray = vec3((vUv.x * 2.0 - 1.0 - uShift) / uLens.x, (vUv.y * 2.0 - 1.0 - uLift) / uLens.y, -1.0) * uTurn;
      float far = (uPlan.x - uEye.y) / ray.y;
      if (ray.y < -0.0005 && far > 0.0) {
        vec2 p = uEye.xz + far * ray.xz;
        float r = length(p), thin = fwidth(r) * 1.2 + 0.004, pitch = uPlan.y * 0.25;
        float rings = (1.0 - smoothstep(0.0, thin, abs(fract(r / pitch + 0.5) - 0.5) * pitch)) * 0.075;
        rings += (1.0 - smoothstep(0.0, thin * 1.4, abs(r - uPlan.y))) * 0.3;
        float spoke = 0.0;
        if (uPlan.z > 0.5) {
          float part = 6.2831853 / uPlan.z, turn = (atan(p.y, p.x) - 1.5707963 - uRound) / part;
          spoke = (1.0 - smoothstep(0.0, thin, abs(fract(turn + 0.5) - 0.5) * part * r)) * 0.07 * step(uPlan.y * 0.22, r) * (1.0 - smoothstep(uPlan.y, uPlan.y * 1.6, r));
        }
        float glow = 0.08 * exp(-r * r * 5.6 / (uPlan.y * uPlan.y));
        ground += (ACCENT * 0.8) * (rings + spoke + glow) * exp(-r * 0.52 / max(uPlan.y, 3.4)) * uFloor;
      }
    }
    // Where the streaks of the stream meet there is a light: a small bright core in
    // a wide soft one.
    if (uCore > 0.001) {
      vec2 m = vUv - vec2(0.5 + uShift * 0.5, 0.5 + uLift * 0.5);
      m.x *= uRes.x / uRes.y;
      float r2 = dot(m, m);
      ground += (ACCENT * 0.9) * (0.16 * exp(-r2 * 60.0) + 0.07 * exp(-r2 * 6.0)) * uCore;
    }
    // Behind the mark at the end, a soft light, as wide as the mark is tall.
    if (uHalo > 0.001) {
      vec2 h = vUv - vec2(0.5 + uShift * 0.5, 0.5 + uLift * 0.5);
      h.x *= uRes.x / uRes.y;
      float k = length(h) / uHaloSize;
      ground += (ACCENT * 0.8) * 0.085 * exp(-k * k * 0.8) * uHalo;
    }
    vec3 letter = vec3(0.0);
    float cover = 0.0;
    if (uSolid > 0.001) {
      // follow the eye's ray to the plane on which the letter lies
      vec3 ray = vec3((vUv.x * 2.0 - 1.0 - uShift) / uLens.x, (vUv.y * 2.0 - 1.0 - uLift) / uLens.y, -1.0) * uTurn;
      vec2 p = (uEye.xy - ray.xy * uEye.z / ray.z) / 0.6;
      float d = min(hook(p), hook(-p)), thin = max(fwidth(length(p)), 0.002);
      vec2 at = vec2(p.x / 4.8 + 0.5, 0.5 - p.y / 6.0);
      float n = floor(uLamp), lit = mix(under(at, n), under(at, n + 1.0), uLamp - n);
      // a pool of light on the ground, and in it the shadow of the letter
      vec2 rim = abs(at - 0.5) * 2.0;
      float inside = (1.0 - smoothstep(0.78, 1.0, rim.x)) * (1.0 - smoothstep(0.78, 1.0, rim.y));
      ground += vec3(0.050, 0.055, 0.060) * exp(-dot(p, p) * 0.10) * uSolid;
      ground *= mix(1.0, clamp(lit / 0.095, 0.0, 1.15), inside * uSolid);
      // Under the pointer the letter is not solid but blocks, which the pointer breaks loose
      // (BLOCK_VS); the edge of that place runs along whole blocks.
      vec2 cell = (floor(p / 0.062) + 0.5) * 0.062 - p;
      vec2 away = (vUv * 2.0 - 1.0 - uPointer) * vec2(uRes.x / uRes.y, 1.0) + cell * 0.6 * uLens.y / uEye.z;
      float near = exp(-dot(away, away) / 0.05) * uTouch;
      near = near * near * (3.0 - 2.0 * near);
      cover = (1.0 - smoothstep(-thin, thin * 0.4, d)) * uSolid * step(near, 0.11);
      letter = vec3(0.985, 0.995, 1.0) * lit * 1.04;
    }
    vec4 blocks = texture(uScene, vUv);
    vec3 glow = texture(uGlow, vUv).rgb * 0.95 * uDim * (1.0 - uSolid);
    vec3 c = mix(ground + blocks.rgb * uDim * (1.0 - uSolid) + glow, letter * uDim, cover);
    c = mix(c, blocks.rgb / max(blocks.a, 0.001) * uDim, blocks.a * uSolid);
    vec2 v = vUv - 0.5;
    c *= 1.0 - dot(v, v) * 0.75;
    c += (hash(vUv * uRes + fract(uTime) * 61.0) - 0.5) * 0.022;
    frag = vec4(c, 1.0);
  }`;

  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(p, i).name;
      u[name] = gl.getUniformLocation(p, name);
    }
    return { p, u };
  };

  let blockP, brightP, blurP, finalP;
  try {
    blockP = program(BLOCK_VS, BLOCK_FS);
    brightP = program(SCREEN_VS, BRIGHT_FS);
    blurP = program(SCREEN_VS, BLUR_FS);
    finalP = program(SCREEN_VS, FINAL_FS);
  } catch (e) {
    console.warn("home.js: the stage is off:", e.message);
    root.classList.add("no-gl");
    return;
  }

  // ---- geometry ----

  const cube = [];
  for (const [n, u, v] of [
    [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
    [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
    [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]],
  ]) {
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      for (let k = 0; k < 3; k++) cube.push((n[k] + u[k] * a + v[k] * b) * 0.5);
      cube.push(n[0], n[1], n[2]);
    }
  }
  const buffer = (data) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    return b;
  };
  const blocks = gl.createVertexArray();
  gl.bindVertexArray(blocks);
  buffer(new Float32Array(cube));
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  const seeds = new Float32Array(N * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = rand();
  buffer(seeds);
  gl.enableVertexAttribArray(6); gl.vertexAttribPointer(6, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(6, 1);
  for (let loc = 2; loc <= 5; loc++) { gl.enableVertexAttribArray(loc); gl.vertexAttribDivisor(loc, 1); }
  const made = new Map();
  for (const s of SCENES) {
    if (!made.has(s.data)) made.set(s.data, buffer(s.data));
    s.buffer = made.get(s.data);
  }
  // which formation the blocks come from (attributes 2, 3) and go to (4, 5)
  const bound = [-1, -1];
  const bind = (slot, kind) => {
    if (bound[slot] === kind) return;
    bound[slot] = kind;
    gl.bindBuffer(gl.ARRAY_BUFFER, SCENES[kind].buffer);
    gl.vertexAttribPointer(2 + slot * 2, 4, gl.FLOAT, false, 32, 0);
    gl.vertexAttribPointer(3 + slot * 2, 4, gl.FLOAT, false, 32, 16);
  };
  const screen = gl.createVertexArray();

  // the letter under its eight lamps; until it is here, the blocks stand in for it
  const markTex = gl.createTexture();
  let markHere = 0;
  gl.bindTexture(gl.TEXTURE_2D, markTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([0]));
  const picture = new Image();
  picture.onload = () => {
    if (lost || Math.max(picture.width, picture.height) > gl.getParameter(gl.MAX_TEXTURE_SIZE)) return;
    gl.bindTexture(gl.TEXTURE_2D, markTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, picture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    markHere = reduce ? 1 : 0.001;
    dirty = true;
  };
  picture.src = "assets/mark-light.webp";
  // where the lamp stands round the letter: high on the left, and it wanders slowly
  let lamp = 2.36;

  // ---- targets: the scene with 4 samples a pixel, and two small ones for the glow ----

  let lost = false;
  let W = 0, H = 0, GW = 0, GH = 0;
  const msaa = { fb: gl.createFramebuffer(), color: gl.createRenderbuffer(), depth: gl.createRenderbuffer() };
  const target = () => ({ fb: gl.createFramebuffer(), tex: gl.createTexture() });
  const scene = target(), glowA = target(), glowB = target();
  const sizeTarget = (t, w, h) => {
    gl.bindTexture(gl.TEXTURE_2D, t.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0);
  };
  const resize = () => {
    // at most about four million pixels, whatever the screen
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = canvas.clientWidth, ch = canvas.clientHeight;
    dpr = Math.min(dpr, Math.sqrt(4.2e6 / Math.max(1, cw * ch)));
    const w = Math.max(2, Math.round(cw * dpr)), h = Math.max(2, Math.round(ch * dpr));
    if (w === W && h === H) return;
    W = canvas.width = w; H = canvas.height = h;
    GW = Math.max(2, W >> 2); GH = Math.max(2, H >> 2);
    const samples = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    gl.bindRenderbuffer(gl.RENDERBUFFER, msaa.color);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA8, W, H);
    gl.bindRenderbuffer(gl.RENDERBUFFER, msaa.depth);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, W, H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, msaa.fb);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, msaa.color);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, msaa.depth);
    sizeTarget(scene, W, H);
    sizeTarget(glowA, GW, GH);
    sizeTarget(glowB, GW, GH);
    dirty = true;
  };

  // ---- the journey ----

  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  const smooth = (x) => x * x * (3 - 2 * x);
  const mix = (a, b, t) => a + (b - a) * t;

  // How far the page is along the acts: 2.5 is halfway from the third act to the fourth.
  // An act begins to form with the first pixel of scroll toward it and is formed when
  // its top is near the top of the window, so no scroll goes unanswered for long.
  const where = () => {
    const vh = window.innerHeight;
    let at = 0;
    for (let i = 1; i < acts.length; i++) {
      const t = clamp01((vh - acts[i].getBoundingClientRect().top) / (0.78 * vh));
      if (t <= 0) break;
      at = i - 1 + t;
    }
    return at;
  };

  const hud = document.querySelector(".hud");
  const hudN = document.getElementById("hud-n"), hudName = document.getElementById("hud-name");
  const rail = document.querySelector(".hud-rail");
  const ticks = rail ? acts.map(() => rail.appendChild(document.createElement("li"))) : [];
  let shown = -1;
  const readout = (i) => {
    if (i === shown) return;
    shown = i;
    if (tagline) tagline.dataset.act = i;
    if (hudN) hudN.textContent = String(i).padStart(2, "0");
    if (hudName) hudName.textContent = acts[i].dataset.name || "";
    ticks.forEach((li, k) => li.classList.toggle("on", k === i));
  };
  const footer = document.querySelector("footer.site");
  // the last act leaves room for the footer, so that the two fill the window together
  if (footer) {
    const room = () => root.style.setProperty("--footer", footer.offsetHeight + "px");
    room();
    if ("ResizeObserver" in window) new ResizeObserver(room).observe(footer);
  }
  if (hud && footer && "IntersectionObserver" in window) {
    new IntersectionObserver((es) => hud.classList.toggle("away", es[0].isIntersecting)).observe(footer);
  }

  const tagline = document.querySelector(".tagline");
  const markSpace = acts[acts.length - 1].querySelector(".mark-space");
  const orbit = document.querySelector(".orbit");
  const orbitNames = orbit ? Array.from(orbit.children) : [];
  const orbitAct = orbit ? acts.indexOf(orbit.closest("[data-scene]")) : -1;
  let dirty = true, goal = where(), at = goal;
  let px = 0, py = 0, lookX = 0, lookY = 0;
  // the pointer as the blocks feel it: eased, and fading when it has rested a while
  let feelX = 0, feelY = 0, touch = 0, movedAt = -1e9;
  // how fast the pointer goes, and how far the light has run along the mark: it runs
  // on its own, and races when the pointer does
  let rushX = 0, rushY = 0, beforeX = 0, beforeY = 0, run = 0;
  // how fast the journey moves, in acts a second: the blocks and the lines feel it
  let pace = 0, lagShown = 0;
  // Every act has its own clock, and its scene runs on it. The clock stands at zero
  // until the page has come to rest on the act, so a scene begins when it is looked
  // at, and it goes back to zero once another act is nearer.
  const clocks = new Float32Array(acts.length);
  // the sign that is lit and the form that stands, to tell when they change
  let litNow = -1, formNow = 0, shiftNow = 0;
  if (!reduce) root.classList.add("staged");
  // the blocks arrive from the field when the page opens at its top
  let opening = reduce || goal > 0.02 ? 1 : 0;
  const moved = () => { goal = where(); dirty = true; };
  window.addEventListener("scroll", moved, { passive: true });
  window.addEventListener("resize", () => { resize(); moved(); });
  // the page grows after it loads (the race builds its lanes when it is first seen),
  // and that moves the acts without a scroll
  if ("ResizeObserver" in window) new ResizeObserver(moved).observe(document.body);
  if (!reduce) {
    window.addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse" || e.pointerType === "pen") movedAt = performance.now();
      px = e.clientX / window.innerWidth * 2 - 1;
      py = e.clientY / window.innerHeight * 2 - 1;
    }, { passive: true });
  }
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true; root.classList.add("no-gl"); });

  const proj = new Float32Array(16), view = new Float32Array(16);
  view[15] = 1;

  const draw = (time) => {
    const narrow = window.innerWidth < 960;
    const i0 = Math.min(acts.length - 2, Math.floor(at)), f = mix(clamp01(at - i0), smooth(clamp01(at - i0)), 0.6);
    const a0 = acts[i0], a1 = acts[i0 + 1];
    // two acts of one scene: the blocks stay where they are, only the light changes
    let k0 = a0.kind, k1 = a1.kind, t = k0 === k1 ? 0 : f;
    const s0 = SCENES[k0], s1 = SCENES[k1];
    const yawOf = (s) => s.yaw + s.sway * Math.sin(time * 0.35) + s.spin * time;
    let yaw = mix(yawOf(s0), yawOf(s1), f) + lookX * 0.42 * (1 - mix(s0.still || 0, s1.still || 0, f)) + pace * 0.1;
    const tilt = mix(s0.tilt, s1.tilt, f) - lookY * 0.24 * (1 - mix(s0.still || 0, s1.still || 0, f)) + (narrow ? mix(s0.steep || 0, s1.steep || 0, f) : 0);
    // the eye leans in while the page moves
    let dist = mix(s0.dist, s1.dist, f) * (1 - Math.min(0.1, Math.abs(pace) * 0.05));
    let shift = narrow ? 0 : mix(a0.side, a1.side, f);
    shiftNow = shift;
    let dim = mix(a0.dim, a1.dim, f);
    // in flight the blocks reach over the lines, so they fly a little darker
    if (k0 !== k1) dim *= 1 - 0.3 * Math.sin(f * Math.PI);
    if (opening < 1) {
      const e = 1 - Math.pow(1 - opening, 3);
      k0 = 3; k1 = a0.kind; t = e;
      dist = mix(10, s0.dist, e); yaw += (1 - e) * 0.9; dim *= 0.3 + 0.7 * e;
    }
    const aspect = W / H;
    // on a tall screen the eye steps back so that a scene keeps its width
    dist *= Math.max(1, Math.min(2.4, (narrow ? 1.05 : 1.5) / aspect));
    // a scene that is wider than the others stands further off on a narrow screen
    if (narrow) dist *= mix(s0.far || 1, s1.far || 1, f);
    // on a narrow screen the scene stands above the lines
    let lift = narrow ? mix(a0.up, a1.up, f) : mix(a0.lift, a1.lift, f);
    // The last mark stands in the room the page leaves for it (.mark-space), whatever
    // the window: in its middle, and as tall as most of it.
    let markHalf = 0.2;
    if (i0 + 2 === acts.length && markSpace) {
      const r = markSpace.getBoundingClientRect(), vh = window.innerHeight;
      const tall = Math.max(60, Math.min(r.height * 0.82, vh * 0.46, r.width * 0.9));
      dist = mix(dist, 2.83 / Math.tan(0.31) * vh / (2 * tall), f);
      lift = mix(lift, 1 - (2 * r.top + r.height) / vh, f);
      markHalf = tall / vh / 2;
    }

    const fl = 1 / Math.tan(0.31), near = 0.1, far = 60;
    gl.useProgram(finalP.p);
    gl.uniform1f(finalP.u.uHaloSize, markHalf);
    proj.fill(0);
    proj[0] = fl / aspect; proj[5] = fl; proj[10] = (far + near) / (near - far); proj[11] = -1; proj[14] = 2 * far * near / (near - far);
    proj[9] = -lift;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(tilt), sp = Math.sin(tilt);
    view[0] = cy; view[1] = sp * sy; view[2] = -cp * sy;
    view[4] = 0; view[5] = cp; view[6] = sp;
    view[8] = sy; view[9] = -sp * cy; view[10] = cp * cy;
    view[14] = -dist;

    gl.bindFramebuffer(gl.FRAMEBUFFER, msaa.fb);
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.useProgram(blockP.p);
    gl.bindVertexArray(blocks);
    bind(0, k0); bind(1, k1);
    gl.uniformMatrix4fv(blockP.u.uProj, false, proj);
    gl.uniformMatrix4fv(blockP.u.uView, false, view);
    gl.uniform1f(blockP.u.uT, t);
    gl.uniform1f(blockP.u.uTime, time);
    gl.uniform1f(blockP.u.uTime0, opening < 1 ? time : clocks[i0]);
    gl.uniform1f(blockP.u.uTime1, opening < 1 ? 0 : clocks[i0 + 1]);
    gl.uniform1f(blockP.u.uShift, shift);
    gl.uniform1f(blockP.u.uTouch, touch);
    gl.uniform1f(blockP.u.uAspect, aspect);
    gl.uniform2f(blockP.u.uPointer, feelX, -feelY);
    gl.uniform2f(blockP.u.uRush, rushX * aspect, -rushY);
    gl.uniform1f(blockP.u.uRun, run);
    gl.uniform1f(blockP.u.uScroll, pace);
    gl.uniform1i(blockP.u.uK0, k0);
    gl.uniform1i(blockP.u.uK1, k1);
    gl.uniform2f(blockP.u.uFog, dist + 1.5, dist + 10.5);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, N);

    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, msaa.fb);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, scene.fb);
    gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(screen);
    gl.activeTexture(gl.TEXTURE0);
    const pass = (prog, to, w, h, tex) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, to);
      gl.viewport(0, 0, w, h);
      gl.useProgram(prog.p);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(prog.u.uTex, 0);
    };
    pass(brightP, glowA.fb, GW, GH, scene.tex);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    for (const r of [1, 2.2]) {
      pass(blurP, glowB.fb, GW, GH, glowA.tex);
      gl.uniform2f(blurP.u.uStep, r / GW, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      pass(blurP, glowA.fb, GW, GH, glowB.tex);
      gl.uniform2f(blurP.u.uStep, 0, r / GH);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.useProgram(finalP.p);
    gl.bindTexture(gl.TEXTURE_2D, scene.tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, glowA.tex);
    gl.uniform1i(finalP.u.uScene, 0);
    gl.uniform1i(finalP.u.uGlow, 1);
    gl.uniform2f(finalP.u.uRes, W, H);
    gl.uniform1f(finalP.u.uDim, dim);
    gl.uniform1f(finalP.u.uShift, shift);
    gl.uniform1f(finalP.u.uTime, time);
    // The floor: under the targets, with a spoke for each sign, and under the forms,
    // plain. Whichever of the two acts is nearer has it.
    const share = (n) => n === orbitAct || acts[n].kind === 2 ? 1 : 0;
    const floor = opening < 1 ? 0 : mix(share(i0), share(i0 + 1), f);
    gl.uniform1f(finalP.u.uFloor, floor * dim);
    // The letter is solid while the page rests on it, and is blocks as soon as it leaves.
    const letterOf = (n) => acts[n].kind === 0 || acts[n].kind === 4;
    let solid = Math.max(letterOf(i0) ? 1 - smooth(clamp01((at - i0) / 0.09)) : 0, letterOf(i0 + 1) ? smooth(clamp01((at - i0 - 0.9) / 0.09)) : 0);
    if (opening < 1) solid = letterOf(i0) ? smooth(clamp01((opening - 0.72) / 0.28)) : 0;
    gl.uniform1f(finalP.u.uSolid, solid * smooth(clamp01(markHere)));
    gl.uniform1f(finalP.u.uTouch, touch);
    gl.uniform2f(finalP.u.uPointer, feelX, -feelY);
    gl.uniform1f(finalP.u.uLamp, ((lamp / TAU + 1) % 1) * 8);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, markTex);
    gl.uniform1i(finalP.u.uMark, 2);
    gl.uniform3f(finalP.u.uEye, view[2] * dist, view[6] * dist, view[10] * dist);
    gl.uniformMatrix3fv(finalP.u.uTurn, false, [view[0], view[1], view[2], view[4], view[5], view[6], view[8], view[9], view[10]]);
    gl.uniform2f(finalP.u.uLens, proj[0], proj[5]);
    if (floor > 0) {
      const of = share(i0) && (f < 0.5 || !share(i0 + 1)) ? i0 : i0 + 1;
      gl.uniform3f(finalP.u.uEye, view[2] * dist, view[6] * dist, view[10] * dist);
      gl.uniformMatrix3fv(finalP.u.uTurn, false, [view[0], view[1], view[2], view[4], view[5], view[6], view[8], view[9], view[10]]);
      gl.uniform2f(finalP.u.uLens, proj[0], proj[5]);
      if (of === orbitAct) gl.uniform3f(finalP.u.uPlan, -1.15, ORBIT, AROUND);
      else gl.uniform3f(finalP.u.uPlan, -1.85, 1.5, 0);
      gl.uniform1f(finalP.u.uRound, orbitAct < 0 ? 0 : clocks[orbitAct] * ORBIT_PACE);
    }
    const last = acts.length - 1;
    gl.uniform1f(finalP.u.uHalo, opening < 1 ? 0 : (i0 + 1 === last ? f : 0) * dim);
    gl.uniform1f(finalP.u.uHaloTime, clocks[last]);
    gl.uniform1f(finalP.u.uLift, lift);
    // the light at the end of the stream grows as the stream gathers speed
    const core = (n) => acts[n].kind === 1 ? 1 - Math.exp(-clocks[n] * 0.8) : 0;
    gl.uniform1f(finalP.u.uCore, opening < 1 ? 0 : mix(core(i0), core(i0 + 1), f) * dim);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // the names of the targets follow their cubes: the same round as in the shader,
    // through the same eye, onto the page
    if (orbit && orbitAct >= 0 && acts[orbitAct].here) {
      const tm = clocks[orbitAct], box = orbit.getBoundingClientRect();
      const lit = Math.round(tm * 0.4) % AROUND;
      if (lit !== litNow) {
        litNow = lit;
        const round = Math.PI / 2 + lit / AROUND * TAU + tm * ORBIT_PACE;
        tell("lit", { n: lit, side: Math.cos(round), near: (Math.sin(round) + 1) / 2 });
      }
      orbitNames.forEach((li, j) => {
        const round = Math.PI / 2 + j / AROUND * TAU + tm * ORBIT_PACE, x = ORBIT * Math.cos(round), z = ORBIT * Math.sin(round);
        const vx = view[0] * x + view[8] * z, vy = view[1] * x + view[9] * z, vz = view[2] * x + view[10] * z - dist;
        const px = ((proj[0] * vx / -vz + shift) * 0.5 + 0.5) * window.innerWidth - box.left;
        const py = (0.5 - (proj[5] * vy + proj[9] * vz) / -vz * 0.5) * window.innerHeight - box.top;
        // the name hangs under its sign, and fades as the sign goes to the back
        const drop = 0.84 * proj[5] / -vz * window.innerHeight * 0.5 + 6;
        li.style.opacity = (0.35 + 0.65 * clamp01((vz + dist + ORBIT) / (2 * ORBIT))).toFixed(2);
        li.style.transform = "translate(" + px.toFixed(1) + "px," + (py + drop).toFixed(1) + "px) translate(-50%, 0)";
        li.classList.toggle("lit", j === lit);
      });
    }

    readout(Math.round(at));
  };

  resize();
  let last = performance.now();
  const frame = (now) => {
    if (lost) return;
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (reduce) {
      // no motion: each act is a still picture, redrawn only when the act changes
      const still = Math.round(goal);
      if (!dirty && still === at) return;
      at = still; dirty = false;
      draw(0);
      return;
    }
    if (opening < 1) opening = Math.min(1, opening + dt / 2.6);
    const was = at;
    at += (goal - at) * (1 - Math.exp(-dt * 3.6));
    const nearest = Math.round(at);
    for (let i = 0; i < clocks.length; i++) {
      if (i !== nearest) clocks[i] = 0;
      else if (Math.abs(at - i) < 0.06) clocks[i] += dt * acts[i].pace;
      // the words of a panel arrive with its act, and its race starts then
      const here = clocks[i] > 0;
      if (here !== acts[i].here) {
        acts[i].here = here;
        acts[i].classList.toggle("here", here);
        const race = here && acts[i].querySelector(".race");
        if (race && race.run) race.run();
        if (here) { litNow = -1; formNow = 0; if (opening === 1) tell("arrive", { n: i, last: i === acts.length - 1 }); }
      }
    }
    // the forms change as in the shader, and are told halfway down the body
    if (acts[nearest].kind === 2 && clocks[nearest] > 0) {
      const form = Math.floor((clocks[nearest] * 0.045 + 0.105) * 3 + 0.35);
      if (form > formNow) { formNow = form; tell("form"); }
    }
    if (dt > 0) pace += (Math.max(-2.5, Math.min(2.5, (at - was) / dt)) - pace) * (1 - Math.exp(-dt * 7));
    // the lines hang back a little too
    const lag = Math.round(pace * -16);
    if (tagline && lag !== lagShown) { lagShown = lag; tagline.style.setProperty("--lag", lag + "px"); }
    lookX += (px - lookX) * (1 - Math.exp(-dt * 3));
    lookY += (py - lookY) * (1 - Math.exp(-dt * 3));
    feelX += (px - feelX) * (1 - Math.exp(-dt * 6));
    feelY += (py - feelY) * (1 - Math.exp(-dt * 6));
    if (dt > 0) {
      rushX += ((px - beforeX) / dt - rushX) * (1 - Math.exp(-dt * 9));
      rushY += ((py - beforeY) / dt - rushY) * (1 - Math.exp(-dt * 9));
    }
    beforeX = px; beforeY = py;
    const ran = Math.floor(run);
    run += dt * (0.09 + 0.8 * Math.min(2.4, Math.hypot(rushX, rushY)));
    // the light has reached the end of the mark and starts again
    if (Math.floor(run) > ran && (acts[nearest].kind === 0 || acts[nearest].kind === 4) && clocks[nearest] > 0) tell("light", { side: acts[nearest].side });
    touch += ((now - movedAt < 1800 ? 1 : 0) - touch) * (1 - Math.exp(-dt * 2.5));
    if (markHere > 0) markHere = Math.min(1, markHere + dt / 0.8);
    lamp = 2.36 + 0.9 * Math.sin(now / 4200);
    draw(now / 1000);
  };
  requestAnimationFrame(frame);

  // for sound.js and for tests of the page: how many acts and blocks there are, where the
  // journey is, and how the stage moves at this moment
  const kinds = acts.map((a) => a.kind);
  // How much of the body the pointer has broken loose, 0 to 1: the sum the shader does for
  // every block, done here for one block in sixteen.
  const loose = () => {
    const n = Math.round(at), kind = kinds[n], tm = clocks[n], d = SCENES[kind].data;
    if (kind === 1 || touch < 0.02 || Math.abs(at - n) > 0.2) return 0;
    const form = Math.floor(((tm * 0.045 + 0.105) % 1) * 3 + 0.35) % 3, aspect = W / H;
    let sum = 0;
    for (let i = 0; i < N; i += 16) {
      let x = d[i * 8], y = d[i * 8 + 1], z = d[i * 8 + 2];
      if (kind === 2) {
        const u = d[i * 8 + 5], a = d[i * 8 + 6] * TAU;
        let r = 1.5, turned = a;
        y = (0.5 - u) * 0.5;
        if (form === 1) { y = (0.5 - u) * 2.9; r = 0.58 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); turned = a + y * 0.9; }
        if (form === 2) { y = 1.25 * (1 - 2 * u); r = Math.sqrt(Math.max(0, 1.5625 - y * y)); }
        x = r * Math.cos(turned); z = r * Math.sin(turned);
      } else if (kind === 5 && d[i * 8 + 5] > -0.5) {
        const round = Math.PI / 2 + d[i * 8 + 5] / AROUND * TAU + tm * ORBIT_PACE;
        x += ORBIT * Math.cos(round); z += ORBIT * Math.sin(round);
      }
      const vx = view[0] * x + view[4] * y + view[8] * z, vy = view[1] * x + view[5] * y + view[9] * z;
      const deep = -(view[2] * x + view[6] * y + view[10] * z + view[14]);
      const ax = (proj[0] * vx / deep + shiftNow - feelX) * aspect, ay = (proj[5] * vy - proj[9] * deep) / deep + feelY;
      sum += Math.exp(-(ax * ax + ay * ay) / 0.05);
    }
    // a tenth of the body is all that one pointer can reach
    return Math.min(1, sum / (N / 16) * 10) * touch;
  };
  window.__stage = {
    acts: acts.length, blocks: N, at: () => at,
    state: () => {
      const a = acts[Math.round(at)];
      return { at, pace, kinds, clock: clocks[Math.round(at)], dim: a.dim, side: a.side, rush: Math.hypot(rushX, rushY), loose: loose(), x: feelX };
    },
  };
})();
