// The playground's worker: compiles and runs one program per message, so that
// a long-running program never blocks the page. The page stops a program by
// terminating the worker.
//
// Messages in:  { source }, or { source, check: true } to check it only (the chat
//               checks the programs of its answers: suraes check, no run)
// Messages out: { type: 'status', text }, { type: 'stdout' | 'stderr', text },
//               { type: 'done', code, compileMs, runMs }, { type: 'error', text }

import { check, compile, run } from './playground.mjs';

let compiler = null;

function post(msg) {
  self.postMessage(msg);
}

function stream(type) {
  const dec = new TextDecoder();
  return (bytes) => post({ type, text: dec.decode(bytes, { stream: true }) });
}

self.onmessage = async (e) => {
  try {
    if (!compiler) {
      post({ type: 'status', text: 'Loading the compiler…' });
      const res = await fetch('suraes.wasm');
      if (!res.ok) throw new Error(`could not load suraes.wasm (HTTP ${res.status})`);
      compiler = await WebAssembly.compile(await res.arrayBuffer());
    }
    if (e.data.check) {
      const t0 = performance.now();
      const ok = await check(compiler, e.data.source, stream('stderr'));
      post({ type: 'done', code: ok ? 0 : 1, compileMs: performance.now() - t0, runMs: null });
      return;
    }
    post({ type: 'status', text: 'Compiling…' });
    const t0 = performance.now();
    const program = await compile(compiler, e.data.source, stream('stderr'));
    const compileMs = performance.now() - t0;
    if (!program) {
      post({ type: 'done', code: 1, compileMs, runMs: null });
      return;
    }
    post({ type: 'status', text: 'Running…' });
    const t1 = performance.now();
    const code = await run(program, stream('stdout'), stream('stderr'));
    post({ type: 'done', code, compileMs, runMs: performance.now() - t1 });
  } catch (err) {
    post({ type: 'error', text: err instanceof Error ? err.message : String(err) });
  }
};
