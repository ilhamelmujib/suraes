// The sound of the home page, made in the browser with Web Audio: there is no audio file.
//
// It follows the blocks of home.js. Every act has a chord that the pad glides to; when
// the blocks fly from one scene to the next there is air and a shower of small glass
// notes; the stream has wind and a run of notes that gathers speed with it; a form that
// changes, a bar that ends and a sign that is lit each ring once, on the side of the
// window where they are. The pointer breaks blocks loose with a crack, and the figures of
// the race climb with a harp.
//
// Nothing sounds until the visitor asks for it, with the button at the foot of the
// window. The choice is kept for the next visit, where the first click or key starts it,
// as browsers ask.
(() => {
  "use strict";
  const stage = window.__stage;
  if (!stage || !stage.state || !(window.AudioContext || window.webkitAudioContext)) return;

  const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  // One chord an act, low to high, all of them from D major so that any two of them
  // meet: home, the run, the forms, the race, the round of signs, and home again.
  const CHORDS = [
    [38, 45, 54, 57, 64],
    [35, 42, 50, 57, 61],
    [31, 43, 50, 54, 59],
    [40, 47, 54, 55, 62],
    [33, 45, 52, 59, 62],
    [38, 45, 54, 57, 66],
  ];
  const SIGNS = [62, 64, 66, 69, 71, 74];   // a sign each, going up round the orbit
  const HARP = [57, 59, 62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86, 88];
  const GLASS = [74, 76, 78, 81, 83, 86, 88, 90, 93];

  // The instrument, on any audio context (a test renders it to a buffer). `frame` is
  // called as the page draws, with the state of the stage; `hear` when something happens.
  const instrument = (ctx, out) => {
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const filter = (type, f, q, to) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };

    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -14; limit.knee.value = 12; limit.ratio.value = 6; limit.attack.value = 0.004; limit.release.value = 0.3;
    limit.connect(out);
    const dry = gain(1.5, limit);

    // the room: four seconds, darker as it fades
    const rate = ctx.sampleRate, len = Math.floor(rate * 4), room = ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c++) {
      const d = room.getChannelData(c);
      let low = 0;
      for (let i = 0; i < len; i++) {
        const k = i / len, open = 0.55 * Math.pow(1 - k, 2) + 0.03;
        low += (Math.random() * 2 - 1 - low) * open;
        d[i] = low * Math.pow(1 - k, 2.6) * Math.min(1, i / (rate * 0.012));
      }
    }
    const hall = ctx.createConvolver();
    hall.buffer = room;
    hall.connect(gain(1.7, limit));
    const wet = gain(1, hall);

    // ---- the pad: five voices that glide from chord to chord ----
    const padOut = gain(0.0001, dry);
    padOut.connect(gain(0.55, wet));
    const padTone = filter("lowpass", 620, 0.4, padOut);
    const voices = CHORDS[0].map((m, i) => {
      const g = gain(i === 0 ? 0.13 : 0.06, padTone);
      const oscs = [["sawtooth", -5, 0.28], ["sawtooth", 6, 0.28], [i === 0 ? "sine" : "triangle", 0, 0.9]].map(([type, cents, v]) => {
        const o = ctx.createOscillator();
        o.type = type; o.frequency.value = hz(m); o.detune.value = cents;
        o.connect(gain(v, g)); o.start();
        return o;
      });
      // each voice swells and sinks at its own pace, so that the chord is never still
      const swell = ctx.createOscillator();
      swell.frequency.value = 0.05 + i * 0.023;
      swell.connect(gain(i === 0 ? 0.02 : 0.03, g.gain));
      swell.start();
      return oscs;
    });
    padOut.gain.setTargetAtTime(0.24, ctx.currentTime, 1.6);

    // ---- air: noise for the flight of the blocks, and for the stream ----
    const hiss = ctx.createBuffer(1, rate * 3, rate), hd = hiss.getChannelData(0);
    for (let i = 0; i < hd.length; i++) hd[i] = Math.random() * 2 - 1;
    const air = (f, q) => {
      const src = ctx.createBufferSource(), pan = ctx.createStereoPanner(), g = gain(0, pan);
      src.buffer = hiss; src.loop = true;
      const band = filter("bandpass", f, q, g);
      src.connect(band); src.start(0, Math.random() * 2);
      pan.connect(dry); pan.connect(gain(0.6, wet));
      return { band, g, pan };
    };
    const flight = air(500, 0.9), wind = air(300, 0.6);

    // ---- notes ----
    let sounding = 0;
    // [times the pitch, how loud, how long]
    const BODIES = {
      bell: [[1, 1, 1], [2, 0.32, 0.6], [3.01, 0.12, 0.35], [5.4, 0.05, 0.12]],
      glass: [[1, 1, 1], [2.76, 0.28, 0.35]],
      harp: [[1, 1, 1], [2, 0.16, 0.45], [3, 0.04, 0.2]],
      pluck: [[1, 1, 1], [2, 0.25, 0.4]],
    };
    const note = (body, midi, loud, lasts, side = 0, when = 0, far = 0.7) => {
      if (sounding > 44) return;
      const t = Math.max(ctx.currentTime, when) + 0.005, pan = ctx.createStereoPanner(), f = hz(midi);
      pan.pan.value = clamp(side, -0.9, 0.9);
      pan.connect(dry);
      const send = gain(far, wet);
      pan.connect(send);
      const parts = BODIES[body];
      parts.forEach(([times, level, long], i) => {
        const o = ctx.createOscillator(), g = gain(0, pan), end = t + lasts * long;
        o.frequency.value = f * times;
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(loud * level, t + (body === "bell" ? 0.012 : body === "harp" ? 0.007 : 0.004));
        g.gain.exponentialRampToValueAtTime(0.00001, end);
        o.connect(g); o.start(t); o.stop(end + 0.02);
        if (i === 0) { sounding++; o.onended = () => { sounding--; pan.disconnect(); send.disconnect(); }; }
      });
    };
    // a soft low knock, more felt than heard, falling from one pitch to another
    const knock = (loud, from, to, falls) => {
      const t = ctx.currentTime + 0.005, o = ctx.createOscillator(), g = gain(0, dry);
      o.frequency.setValueAtTime(from, t);
      o.frequency.exponentialRampToValueAtTime(to, t + falls);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(loud, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.00001, t + falls * 3.2);
      g.connect(gain(0.3, wet));
      o.connect(g); o.start(t); o.stop(t + falls * 3.4);
    };

    // a short piece of the hiss, through a narrow band: the grain of a click or a splinter
    let grains = 0;
    const grain = (loud, f, q, lasts, side, when, far) => {
      if (grains > 40) return;
      const t = Math.max(ctx.currentTime, when) + 0.003, src = ctx.createBufferSource(), pan = ctx.createStereoPanner();
      const g = gain(0, pan), send = gain(far, wet);
      src.buffer = hiss;
      src.connect(filter("bandpass", f, q, g));
      pan.pan.value = clamp(side, -0.9, 0.9);
      pan.connect(dry); pan.connect(send);
      // a narrow band lets little through, so it is given back here
      g.gain.setValueAtTime(loud * Math.sqrt(q) * 1.6, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + lasts);
      grains++;
      src.onended = () => { grains--; pan.disconnect(); send.disconnect(); };
      src.start(t, Math.random() * 2.5, lasts + 0.02);
    };
    // one splinter of a block: a dry snap, and now and then the ring of what it is made of
    const shard = (loud, side, when) => {
      grain(loud, 1700 + 4600 * Math.random() * Math.random(), 3 + 5 * Math.random(), 0.03 + 0.06 * Math.random(), side, when, 0.35);
      if (Math.random() < 0.4) note("glass", pick(GLASS) + 12, loud * 0.22, 0.25 + 0.3 * Math.random(), side, when, 0.7);
    };
    const click = (loud, f, side, when) => grain(loud, f, 5, 0.022, side, when, 0.15);

    let broken = false, counted = -9, string = -1, beat = 0, tock = false;
    let act = -1, before = ctx.currentTime, shower = 0, stir = 0, step = 0, nextRun = 0, nextSong = ctx.currentTime + 2.5;
    const glide = (n) => {
      act = n;
      const t = ctx.currentTime;
      CHORDS[n % CHORDS.length].forEach((m, i) => voices[i].forEach((o) => o.frequency.setTargetAtTime(hz(m), t, 0.16 + 0.07 * i)));
    };

    const frame = (s) => {
      const t = ctx.currentTime, dt = Math.min(0.1, t - before);
      if (dt < 0.03) return;
      before = t;
      const n = Math.round(s.at), kind = s.kinds[n], fast = Math.min(2.5, Math.abs(s.pace));
      if (n !== act) glide(n);
      const chord = CHORDS[n % CHORDS.length];

      // the flight from act to act: air that opens with the speed of the scroll
      const between = Math.sin(Math.PI * (s.at - Math.floor(s.at)));
      flight.g.gain.setTargetAtTime(0.11 * Math.min(1, fast / 1.4), t, 0.07);
      flight.band.frequency.setTargetAtTime(260 + 1300 * Math.min(1, fast / 2), t, 0.09);
      flight.pan.pan.setTargetAtTime(clamp(s.side, -0.6, 0.6), t, 0.2);
      padTone.frequency.setTargetAtTime(560 + 900 * Math.min(1, fast / 2) + 240 * Math.sin(t * 0.21), t, 0.25);

      // and the blocks in it: glass, going up on the way down the page and down on the way up
      shower += dt * 20 * between * Math.min(1, fast / 0.9);
      while (shower > 1) {
        shower--;
        const along = s.at - Math.floor(s.at), i = clamp(Math.round(along * 8 + (Math.random() - 0.5) * 4), 0, 8);
        note("glass", GLASS[i], 0.012 + 0.016 * Math.random(), 0.5 + 0.7 * Math.random(), (Math.random() - 0.5) * 1.6, t + Math.random() * 0.06, 0.9);
      }

      // The pointer breaks the body: a crack where it goes in, splinters for as long as it
      // moves through, more of them the more blocks are loose, and small clicks as they
      // find their places again.
      if (!broken && s.loose > 0.16 && s.rush > 0.25) {
        broken = true;
        const hard = Math.min(1, 0.45 + s.rush * 0.3);
        for (let i = 0; i < 11; i++) shard(0.2 * hard * (1 - i / 16), s.x * 0.8 + (Math.random() - 0.5) * 0.5, t + Math.pow(i / 11, 1.6) * 0.17);
        knock(0.16 * hard, 210, 90, 0.16);
      } else if (broken && s.loose < 0.1) {
        broken = false;
        for (let i = 0; i < 7; i++) click(0.05 + 0.008 * i, 1300 + 170 * i, s.x * 0.8 + (Math.random() - 0.5) * 0.5, t + 0.04 + 0.5 * (1 - Math.pow(1 - i / 7, 1.7)));
      }
      stir = broken ? stir + dt * 26 * s.loose * Math.min(1.6, s.rush) : 0;
      while (stir > 1) {
        stir--;
        shard(0.07 + 0.1 * Math.random(), s.x * 0.8 + (Math.random() - 0.5) * 0.6, t + Math.random() * 0.05);
      }

      // the stream: wind, and a run of notes, both as fast as the streaks have become
      const speed = kind === 1 && s.clock > 0 ? 1 - Math.exp(-s.clock * 0.8) : 0;
      const level = kind === 1 ? s.dim : 0;
      wind.g.gain.setTargetAtTime(0.055 * speed * level, t, 0.5);
      wind.band.frequency.setTargetAtTime(240 + 620 * speed + 140 * Math.sin(t * 0.6), t, 0.3);
      wind.pan.pan.setTargetAtTime(0.5 * Math.sin(t * 0.23), t, 0.3);
      if (speed > 0 && t - counted > 0.8) {
        if (nextRun < t) nextRun = t + 0.02;
        while (nextRun < t + 0.12) {
          const up = [0, 2, 1, 3, 2, 4, 3, 1][step % 8], octave = step % 16 < 8 ? 12 : 24;
          note("pluck", chord[Math.max(1, up)] + octave, (0.014 + 0.012 * (step % 4 === 0)) * level * (0.4 + 0.6 * speed), 0.34, 0.55 * Math.sin(step * 0.7), nextRun, 0.5);
          step++;
          nextRun += 0.46 - 0.31 * speed;
        }
      } else { step = 0; nextRun = 0; }

      // at rest, a slow note now and then, from the chord of the act
      if (t > nextSong) {
        nextSong = t + 2.4 + Math.random() * 3.2;
        if (fast < 0.15 && kind !== 5) {
          const m = chord[1 + Math.floor(Math.random() * 4)] + pick([12, 12, 24]), side = (Math.random() - 0.5) * 1.2;
          note("bell", m, 0.035, 4.5, side, 0, 1);
          if (Math.random() < 0.45) note("bell", pick(chord.slice(2)) + 24, 0.02, 3.8, -side, t + 0.42, 1);
        }
      }
    };

    const hear = (e) => {
      const t = ctx.currentTime, chord = CHORDS[Math.max(0, act) % CHORDS.length];
      if (e.what === "arrive") {
        knock(0.2, 92, 38, 0.22);
        [1, 2, 3, 4].forEach((v, i) => note("bell", CHORDS[e.n % CHORDS.length][v] + 12, 0.03, 4, (i - 1.5) * 0.35, t + i * 0.07, 1));
        // the journey ends where it began: the home note, two octaves deep, and the chord above
        if (e.last) [26, 38, 50, 62, 66, 69, 74, 78].forEach((m, i) => note("bell", m, i < 2 ? 0.12 : 0.04, 6.5, (i - 3.5) * 0.2, t + 0.35 + i * 0.09, 1));
      } else if (e.what === "program") {
        // the brass pill slides to the next name: one low string before the harp
        note("harp", [50, 52, 54, 57, 59, 62, 64, 66, 69][e.n % 9], 0.05, 1.6, 0, 0, 0.9);
      } else if (e.what === "light") {
        note("bell", 81, 0.03, 3.2, e.side, 0, 1);
        note("glass", 88, 0.018, 2, e.side, t + 0.12, 1);
      } else if (e.what === "form") {
        // the change runs down the body, and so do the notes
        [4, 3, 2, 1].forEach((v, i) => note("bell", chord[v] + 24, 0.022, 3, (i % 2 ? 0.4 : -0.4), t + i * 0.16, 1));
      } else if (e.what === "lit") {
        note("bell", SIGNS[e.n % 6], 0.05 * (0.55 + 0.45 * e.near), 3.6, e.side * 0.8, 0, 1);
        note("glass", SIGNS[e.n % 6] + 12, 0.014, 1.6, e.side * 0.8, t + 0.09, 1);
      } else if (e.what === "count") {
        // The large figure climbs, and a small harp climbs with it: a string for each
        // fourteenth of the way, so it is quick at first and slows as the figure does.
        // While the bars are still running, a watch far away.
        const dt = Math.min(0.05, t - counted);
        counted = t;
        if (e.first < 1) {
          const at = Math.min(HARP.length - 1, Math.floor((1 - Math.pow(1 - e.first, 3)) * HARP.length));
          if (at < string) string = -1;
          if (at > string) { string = at; note("harp", HARP[at], 0.03 + 0.0016 * at, 0.9, (at / HARP.length - 0.5) * 0.7, 0, 0.9); }
        } else {
          string = -1;
          beat += dt * (2.5 + 3.5 * e.left);
          if (beat > 1) { beat--; tock = !tock; note("harp", tock ? 86 : 81, 0.011, 0.16, 0.3, 0, 0.5); }
        }
      } else if (e.what === "row") {
        // the harp lands on a bell and its fifth; the others settle under it, one by one
        if (e.n === 0) {
          note("bell", 74, 0.06, 4.2, 0, 0, 1);
          note("bell", 81, 0.03, 3.6, 0.15, t + 0.05, 1);
        } else note("bell", [71, 69, 66, 64, 62, 59][Math.min(5, e.n - 1)], 0.034, 2.8, 0.3, 0, 1);
      } else if (e.what === "over") {
        note("glass", 86, 0.012, 0.22, e.side, 0, 0.4);
      } else if (e.what === "press") {
        note("pluck", 69, 0.04, 0.5, e.side, 0, 0.6);
        note("pluck", 74, 0.04, 0.8, e.side, t + 0.07, 0.8);
      } else if (e.what === "hello") {
        [50, 57, 62, 66, 69, 76].forEach((m, i) => note("bell", m, 0.036, 4.2, (i - 2.5) * 0.25, t + 0.12 + i * 0.13, 1));
      }
    };
    return { frame, hear };
  };

  // ---- the button, and when it sounds ----

  const KEY = "suraes-sound";
  const kept = () => { try { return localStorage.getItem(KEY) === "on"; } catch { return false; } };
  const keep = (on) => { try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* a private window: this visit only */ } };

  const button = document.createElement("button");
  button.type = "button";
  button.className = "sound";
  button.innerHTML = '<span class="sound-bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span><span class="sound-word">Sound off</span>';
  document.body.appendChild(button);
  const word = button.querySelector(".sound-word"), bars = Array.from(button.querySelectorAll("i"));

  let on = false, ctx = null, master = null, meter = null, levels = null, player = null, sleep = 0;
  const show = () => {
    button.classList.toggle("on", on);
    word.textContent = on ? "Sound on" : "Sound off";
    if (!on) bars.forEach((b) => { b.style.transform = ""; });
  };
  const fade = (to, seconds) => {
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setTargetAtTime(to, t, seconds / 3);
  };
  const wake = () => {
    clearTimeout(sleep);
    ctx.resume();
    fade(1, 1.2);
  };
  const rest = (seconds) => {
    clearTimeout(sleep);
    fade(0, seconds);
    sleep = setTimeout(() => ctx.suspend(), seconds * 1000 + 300);
  };
  const tick = () => {
    if (!on) return;
    requestAnimationFrame(tick);
    if (ctx.state !== "running") return;
    player.frame(stage.state());
    // the bars are the sound itself: four bands, low to high
    meter.getByteFrequencyData(levels);
    [2, 5, 11, 24].forEach((at, i) => { bars[i].style.transform = "scaleY(" + (0.15 + 0.85 * Math.min(1, levels[at] / (215 - i * 22))).toFixed(2) + ")"; });
  };
  const start = () => {
    if (on) return;
    on = true;
    const fresh = !ctx;
    if (fresh) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0;
      meter = ctx.createAnalyser();
      meter.fftSize = 512; meter.smoothingTimeConstant = 0.82;
      levels = new Uint8Array(meter.frequencyBinCount);
      master.connect(meter); meter.connect(ctx.destination);
      player = instrument(ctx, master);
    }
    wake();
    player.hear({ what: "hello" });
    show();
    requestAnimationFrame(tick);
  };
  const stop = () => { on = false; show(); rest(0.5); };

  const side = (e) => e.clientX / window.innerWidth * 1.6 - 0.8;
  button.addEventListener("click", () => { forget(); if (on) stop(); else start(); keep(on); });

  // asked for on an earlier visit: the first click or key of this one starts it
  const again = (e) => {
    if (button.contains(e.target) || (e.type === "keydown" && (e.key === "Escape" || e.metaKey || e.ctrlKey || e.altKey))) return;
    forget();
    start();
  };
  const forget = () => { for (const type of ["click", "keydown"]) window.removeEventListener(type, again, true); };
  if (kept()) for (const type of ["click", "keydown"]) window.addEventListener(type, again, true);

  document.documentElement.addEventListener("stage", (e) => { if (on) player.hear(e.detail); });
  const control = (n) => n instanceof Element ? n.closest("a, button") : null;
  document.addEventListener("pointerover", (e) => {
    if (!on || e.pointerType !== "mouse") return;
    const c = control(e.target);
    if (c && c !== control(e.relatedTarget)) player.hear({ what: "over", side: side(e) });
  });
  document.addEventListener("click", (e) => { if (on && control(e.target) && !button.contains(e.target)) player.hear({ what: "press", side: e.detail ? side(e) : 0 }); });
  // a page that is not looked at is silent
  document.addEventListener("visibilitychange", () => { if (on) { if (document.hidden) rest(0.4); else wake(); } });

  // for tests of the page
  window.__sound = { instrument, on: () => on, running: () => ctx !== null && ctx.state === "running" };
})();
