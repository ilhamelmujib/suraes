// Sound, video, recording and the camera for ui's page (ui/src/audio.sur, sound.sur, recorder.sur, livecamera.sur). The
// page's second file: `loader.js` fetches it the first time the app asks for any of them, so that an app without media
// does not carry it. It uses the loader's names (`files`, `put`, `push`, the canvas `cv`...); its own stay in here.
//
// One handle for each player, recorder and camera. The app asks with `web_call` 40 ("verb", then arguments, all
// separated by U+001F) and reads what each one is doing a few times a second; the answer is text. Pictures
// (<video>) sit under the canvas, which has a hole where the app says a video shows. Only the lock screen's
// buttons are pushed to the app (event 60). Needs a secure page (https or localhost) for the microphone and camera.
window.suraesMedia = (() => {
const media = new Map(), spare = [], refused = {}, devicePerm = { camera: perm.camera || '', microphone: perm.microphone || '' }, asking = {};
let nextMedia = 1, actx = null, sound = null;
const ensureCtx = () => { actx ||= new (window.AudioContext || window.webkitAudioContext)(); actx.resume().catch(() => {}); return actx; };
window.__suraesMedia = { media, ctx: () => actx }; // for the checks
for (const k of Object.keys(devicePerm)) navigator.permissions?.query({ name: k }).then((s) => { const f = () => { devicePerm[k] = s.state; }; f(); s.onchange = f; }).catch(() => {});
// a sound needs a tap before the browser lets it play: the next tap starts what was asked for before it
for (const t of ['pointerdown', 'pointerup', 'keydown', 'touchend']) addEventListener(t, () => {
  if (!media.size) return;
  ensureCtx();
  for (const m of media.values()) if (m.want && m.el.paused) m.el.play().catch(() => {});
}, { capture: true, passive: true });
const types = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', ogg: 'audio/ogg', opus: 'audio/ogg', webm: 'video/webm', mp4: 'video/mp4', mov: 'video/quicktime' };
function urlOf(src, m) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(src)) return src;
  const at = join('/', src), bytes = files.get(at);
  if (bytes) return (m.blob = URL.createObjectURL(new Blob([bytes.slice()], { type: types[at.split('.').pop().toLowerCase()] || '' })));
  return lazy[at] || src;
}
function bad(m, e) { m.err ||= (e && (e.message || e.name)) || 'cannot be played'; }
function playerOf(src, video) {
  const m = { want: false, video, err: '', wait: false, blob: '' };
  m.el = (!video && spare.pop()) || document.createElement(video ? 'video' : 'audio');
  const el = m.el;
  el.playsInline = true; el.preload = 'auto'; el.onended = null;
  el.onerror = () => bad(m, el.error && { message: ['', 'playback was aborted', 'network error', 'cannot be decoded', 'format not supported, or no such file'][el.error.code] });
  el.onwaiting = () => { m.wait = true; };
  el.onplaying = el.oncanplay = () => { m.wait = false; };
  if (video) { el.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;background:#000'; document.body.insertBefore(el, cv); }
  el.src = urlOf(src, m);
  ensureCtx();
  return m;
}
function play(m, rate) {
  m.want = true; m.el.playbackRate = rate || 1;
  m.el.play().catch((e) => { if (e.name !== 'NotAllowedError' && e.name !== 'AbortError') bad(m, e); });
}
function drop(id) {
  const m = media.get(id);
  if (!m) return;
  media.delete(id);
  if (m.stream) m.stream.getTracks().forEach((t) => t.stop());
  m.rec?.stop(true); m.clipRec?.stop(true);
  if (m.ctxNodes) m.ctxNodes.forEach((n) => n.disconnect());
  if (m.el) {
    m.el.pause(); m.el.srcObject = null; m.el.removeAttribute('src'); m.el.load();
    if (m.blob) URL.revokeObjectURL(m.blob);
    if (m.video || m.cam) m.el.remove(); else spare.push(m.el); // one audio element is kept: iOS lets it play on once a tap has started it
  }
}
// the video elements: where each shows, one line each: id, x, y, w, h, fit, then its own place (centre and size, turn, mirrored) or nothing
function place(text) {
  const dpr = devicePixelRatio || 1, px = (v) => Math.round(v * dpr) / dpr, on = new Set();
  for (const l of text.split('\n')) {
    if (!l) continue;
    const [id, x, y, w, h, fit, cx, cy, pw, ph, turn, mir] = l.split('\u001f'), m = media.get(+id);
    if (!m || !m.el) continue;
    on.add(m);
    const own = pw !== '', flip = (mir === '1') !== !!m.front;
    const css = own
      ? `left:${px(+x + +cx - pw / 2)}px;top:${px(+y + +cy - ph / 2)}px;width:${px(+pw)}px;height:${px(+ph)}px;transform:rotate(${turn}deg) scaleX(${flip ? -1 : 1})`
      : `left:${px(+x)}px;top:${px(+y)}px;width:${px(+w)}px;height:${px(+h)}px;transform:${flip ? 'scaleX(-1)' : 'none'}`;
    const all = `position:fixed;pointer-events:none;background:#000;object-fit:${fit === 'cover' ? 'cover' : fit === 'fill' ? 'fill' : 'contain'};${css}`;
    if (m.css !== all) { m.css = all; m.el.style.cssText = all; }
  }
  for (const m of media.values()) if (m.el && (m.video || m.cam) && !on.has(m) && m.css !== 'h') { m.css = 'h'; m.el.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none'; }
}
// a MediaRecorder of `stream` that writes its file into the app's file system when it is stopped (webm or ogg where the browser
// has no mp4 recorder: Safari and Chrome 126 or later have it, Firefox does not)
function recorderOf(stream, mimes, path) {
  const mt = mimes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
  const mr = new MediaRecorder(stream, mt ? { mimeType: mt } : {});
  const o = { state: 0, err: '', mime: (mr.mimeType || mt).split(';')[0], parts: [], drop: false, stop(drop) { o.drop = drop; if (mr.state !== 'inactive') mr.stop(); }, mr };
  mr.ondataavailable = (e) => e.data.size && o.parts.push(e.data);
  mr.onerror = (e) => { o.state = 2; o.err = (e.error && e.error.message) || 'the browser could not record'; };
  mr.onstop = async () => {
    try {
      const b = o.drop ? new Uint8Array() : new Uint8Array(await new Blob(o.parts).arrayBuffer());
      if (!o.drop) saveFile(path, b);
      o.state = o.state || 1;
    } catch (e) { o.state = 2; o.err = String(e.message || e); }
  };
  mr.start(500);
  return o;
}
function saveFile(path, bytes) { const at = join('/', path); put(at, bytes); touch(at); }
const wav = (floats, from, to) => { // 16-bit mono PCM of `floats` (at rate `from`) at rate `to`
  const n = Math.floor(floats.length * to / from), pcm = new DataView(new ArrayBuffer(44 + n * 2)), k = from / to;
  const str = (o, s) => { for (let i = 0; i < s.length; i++) pcm.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); pcm.setUint32(4, 36 + n * 2, true); str(8, 'WAVEfmt '); pcm.setUint32(16, 16, true); pcm.setUint16(20, 1, true); pcm.setUint16(22, 1, true);
  pcm.setUint32(24, to, true); pcm.setUint32(28, to * 2, true); pcm.setUint16(32, 2, true); pcm.setUint16(34, 16, true); str(36, 'data'); pcm.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) { // the mean of the samples that fall into one output sample
    let s = 0, c = 0;
    for (let j = Math.floor(i * k); j < Math.min(floats.length, Math.max(Math.floor((i + 1) * k), Math.floor(i * k) + 1)); j++, c++) s += floats[j];
    pcm.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s / (c || 1))) * 32767, true);
  }
  return new Uint8Array(pcm.buffer);
};
const worklet = 'registerProcessor("rec",class extends AudioWorkletProcessor{constructor(){super();this.b=[];this.n=0}process(i){const c=i[0][0];if(c){this.b.push(c.slice());this.n+=c.length;if(this.n>=4096){this.port.postMessage(this.b);this.b=[];this.n=0}}return true}})';
async function micStart(m, path, asWav, rate) {
  try {
    if (!navigator.mediaDevices) throw new Error('the microphone needs a secure page (https or localhost)');
    const stream = m.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    devicePerm.microphone = 'granted';
    if (!media.has(m.id)) return stream.getTracks().forEach((t) => t.stop());
    const c = ensureCtx(), src = c.createMediaStreamSource(stream), an = m.an = c.createAnalyser();
    an.fftSize = 1024; src.connect(an); m.ctxNodes = [src, an];
    if (asWav) {
      const url = URL.createObjectURL(new Blob([worklet], { type: 'text/javascript' }));
      await c.audioWorklet.addModule(url); URL.revokeObjectURL(url);
      const node = new AudioWorkletNode(c, 'rec'), mute = c.createGain(), chunks = [];
      mute.gain.value = 0; src.connect(node); node.connect(mute); mute.connect(c.destination); m.ctxNodes.push(node, mute);
      node.port.onmessage = (e) => { if (!m.paused) for (const b of e.data) chunks.push(b); };
      m.rec = { state: 0, err: '', mime: 'audio/wav', stop(drop) {
        if (m.rec.state) return;
        m.rec.state = 1;
        if (!drop) { const all = new Float32Array(chunks.reduce((n, b) => n + b.length, 0)); let at = 0; for (const b of chunks) { all.set(b, at); at += b.length; } saveFile(path, wav(all, c.sampleRate, rate)); }
        m.ctxNodes.forEach((n) => n.disconnect()); stream.getTracks().forEach((t) => t.stop());
      } };
    } else {
      m.rec = recorderOf(stream, ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/webm'], path);
      m.rec.mr.addEventListener('stop', () => stream.getTracks().forEach((t) => t.stop()));
    }
    if (m.stopped) m.rec.stop(m.drop);
  } catch (e) { refuse('microphone', e); m.failed = String(e.message || e); }
}
function refuse(kind, e) { if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) { refused[kind] = true; devicePerm[kind] ||= 'prompt'; } }
async function camStart(m, front) {
  try {
    if (!navigator.mediaDevices) throw new Error('the camera needs a secure page (https or localhost)');
    const stream = m.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: front ? 'user' : 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    devicePerm.camera = 'granted';
    if (!media.has(m.id)) return stream.getTracks().forEach((t) => t.stop());
    const track = stream.getVideoTracks()[0], st = track.getSettings(), caps = track.getCapabilities ? track.getCapabilities() : {};
    const n = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput').length;
    const facing = st.facingMode || (front ? 'user' : 'environment');
    m.front = facing === 'user'; m.hasFront = n > 1 || m.front; m.hasBack = n > 1 || !m.front; m.hasFlash = !!caps.torch;
    m.el.srcObject = stream; m.el.muted = true; await m.el.play();
  } catch (e) { refuse('camera', e); m.failed = e.name === 'NotFoundError' ? 'no camera' : String(e.message || e); }
}
return (a) => {
  const id = +a[1], m = media.get(id);
  switch (a[0]) {
    case 'open': { const p = playerOf(a[1], a[2] === '1'); p.id = nextMedia; media.set(nextMedia, p); return String(nextMedia++); }
    case 'p': { // phase (0 opening, 1 ready, 2 failed), position, length (-1: no end), playing, waiting, picture width, height, why
      if (!m) return '2\u001f0\u001f0\u001f0\u001f0\u001f0\u001f0\u001fno player';
      const e = m.el, d = e.duration;
      return [m.err ? 2 : e.readyState >= 1 ? 1 : 0, e.currentTime, d === Infinity ? -1 : d || 0, +(!e.paused && !e.ended && e.readyState >= 3), +(!e.paused && e.readyState < 3), e.videoWidth, e.videoHeight, m.err].join('\u001f');
    }
    case 'play': if (m) play(m, +a[2]); return '';
    case 'pause': if (m) { m.want = false; m.el.pause(); } return '';
    case 'seek': if (m) m.el.currentTime = +a[2]; return '';
    case 'vol': if (m) m.el.volume = Math.max(0, Math.min(1, +a[2])); return '';
    case 'close': drop(id); return '';
    case 'place': place(a.slice(1).join('\u001f')); return '';
    case 'sound': { // a short sound, in place of the one that plays
      if (sound) drop(sound);
      if (!/^[a-z][a-z0-9+.-]*:/i.test(a[1]) && !files.has(join('/', a[1])) && !lazy[join('/', a[1])]) return '0';
      const p = playerOf(a[1], false); p.id = nextMedia; media.set(sound = nextMedia++, p); play(p, 1); p.el.onended = () => { if (sound === p.id) { drop(p.id); sound = null; } };
      return '1';
    }
    case 'nosound': if (sound) drop(sound); sound = null; return '';
    case 'show': { const s = navigator.mediaSession; if (!s) return ''; s.metadata = new MediaMetadata({ title: a[1], artist: a[2] }); s.playbackState = +a[5] > 0 ? 'playing' : 'paused';
      try { if (+a[3] > 0) s.setPositionState({ duration: +a[3], position: Math.min(+a[4], +a[3]), playbackRate: +a[5] || 1 }); } catch (e) { /* a position the browser refuses */ } return ''; }
    case 'remote': { const s = navigator.mediaSession; if (!s) return ''; // the lock screen's buttons come back as event 60
      for (const [act, cmd] of [['play', 'play'], ['pause', 'pause'], ['previoustrack', 'previous'], ['nexttrack', 'next']]) try { s.setActionHandler(act, () => push(60, 0, 0, 0, 0, 0, 0, cmd)); } catch (e) { /* not in this browser */ }
      try { s.setActionHandler('seekto', (d) => push(60, 0, 0, 0, 0, 0, 0, 'seek:' + d.seekTime)); } catch (e) { /* not in this browser */ } return ''; }
    case 'unshow': if (navigator.mediaSession) { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } return '';
    case 'speak': { const s = window.speechSynthesis; if (!s) return '0'; if (a[3] === '1') s.cancel(); const u = new SpeechSynthesisUtterance(a[1]); if (a[2]) u.lang = a[2]; s.speak(u); return '1'; }
    case 'nospeak': window.speechSynthesis?.cancel(); return '';
    case 'perm': { const k = a[1], p = devicePerm[k]; return p === 'granted' ? 'granted' : refused[k] ? 'denied' : p === 'denied' ? 'blocked' : 'ask'; }
    case 'ask': { const k = a[1]; if (asking[k] || !navigator.mediaDevices) { return ''; } asking[k] = true;
      navigator.mediaDevices.getUserMedia(k === 'camera' ? { video: true } : { audio: true }).then((s) => { devicePerm[k] = 'granted'; refused[k] = false; s.getTracks().forEach((t) => t.stop()); }, (e) => refuse(k, e)).finally(() => { asking[k] = false; }); return ''; }
    case 'asked': return asking[a[1]] ? '0' : '1';
    case 'rstart': { const r = { id: nextMedia, paused: false }; media.set(nextMedia++, r); micStart(r, a[1], a[2] === '1', +a[3]); return String(r.id); }
    case 'rp': { // 0 working, 1 done, 2 failed; the loudest sample just now (0 to 1); why; the file's type
      if (!m) return '2\u001f0\u001fno recorder\u001f';
      if (m.failed || m.rec?.state === 2) return `2\u001f0\u001f${m.failed || m.rec.err}\u001f`;
      let peak = 0;
      if (m.an && !m.paused) { const f = new Float32Array(m.an.fftSize); m.an.getFloatTimeDomainData(f); for (const v of f) peak = Math.max(peak, Math.abs(v)); }
      return `${m.rec?.state === 1 ? 1 : 0}\u001f${peak}\u001f\u001f${m.rec?.mime || ''}`;
    }
    case 'rpause': if (m) { m.paused = true; if (m.rec?.mr?.state === 'recording') m.rec.mr.pause(); } return '';
    case 'rresume': if (m) { m.paused = false; if (m.rec?.mr?.state === 'paused') m.rec.mr.resume(); } return '';
    case 'rstop': if (m) { m.stopped = true; m.drop = a[2] === '1'; m.rec?.stop(m.drop); if (m.drop) drop(id); } return '';
    case 'cstart': { const c = { id: nextMedia, cam: true, el: document.createElement('video'), photo: 'n', clip: 'n' }; c.el.playsInline = true; c.el.muted = true; c.el.style.cssText = 'position:fixed;visibility:hidden'; document.body.insertBefore(c.el, cv); media.set(nextMedia++, c); camStart(c, a[1] === '1'); return String(c.id); }
    case 'cp': { // phase, front, back, flash, picture width and height, why, the photo ('n' none, 'f' failed, else 'p' and its file), the clip likewise, its type
      if (!m) return '2\u001f0\u001f0\u001f0\u001f0\u001f0\u001fno camera\u001fn\u001fn\u001f';
      const e = m.el, r = [m.failed ? 2 : e.videoWidth > 0 ? 1 : 0, +!!m.hasFront, +!!m.hasBack, +!!m.hasFlash, e.videoWidth, e.videoHeight, m.failed || '', m.photo, m.clip, m.clipMime || ''];
      if (m.photo !== 'n') m.photo = 'n';
      if (m.clip !== 'n' && m.clip !== 'w') m.clip = 'n';
      return r.join('\u001f');
    }
    case 'cphoto': { if (!m || !m.el.videoWidth) return '0'; const c = document.createElement('canvas'); c.width = m.el.videoWidth; c.height = m.el.videoHeight; c.getContext('2d').drawImage(m.el, 0, 0);
      c.toBlob(async (b) => { try { saveFile(a[2], new Uint8Array(await b.arrayBuffer())); m.photo = 'p' + a[2]; } catch (e) { m.photo = 'f'; } }, 'image/jpeg', 0.92); return '1'; }
    case 'ctorch': if (m?.hasFlash) m.stream.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: a[2] === '1' }] }).catch(() => {}); return '';
    case 'crec': { // a clip, with the microphone's sound when asked: '' or why not
      if (!m || !m.stream || typeof MediaRecorder === 'undefined') return 'the browser cannot record video';
      const go = async () => {
        let s = m.stream;
        if (a[3] === '1') try { const mic = await navigator.mediaDevices.getUserMedia({ audio: true }); m.mic = mic; s = new MediaStream([...m.stream.getVideoTracks(), ...mic.getAudioTracks()]); } catch (e) { /* silent clip */ }
        m.clip = 'w'; m.clipPath = a[2];
        m.clipRec = recorderOf(s, ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'], a[2]);
        m.clipMime = m.clipRec.mime;
        m.clipRec.mr.addEventListener('stop', () => { m.mic?.getTracks().forEach((t) => t.stop()); const o = m.clipRec; const wait = () => (o.state ? (m.clip = o.state === 1 ? 'p' + m.clipPath : 'f') : setTimeout(wait, 20)); wait(); });
      };
      go(); return '';
    }
    case 'cstoprec': if (m?.clipRec) m.clipRec.stop(false); return '';
    case 'cstop': { // a clip still being written is finished first, and the app is told (event 61)
      const o = m?.clipRec;
      if (o && !o.state) { o.stop(false); const w = () => (o.state ? (push(61, 0, 0, 0, 0, 0, 0, o.state === 1 ? 'ok' : 'fail'), drop(id)) : setTimeout(w, 20)); w(); } else drop(id);
      return '';
    }
  }
  return '';
};
})();
