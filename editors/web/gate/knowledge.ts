// The chat's knowledge of suraes beyond llms-full.txt: the language reference, the
// error pages, the standard library's API and the packages' READMEs, cut into
// sections. For each question the gate finds the sections that match it (BM25 over
// words) and adds them to the system message, so that every model, small ones too,
// answers from the documentation and not from its memory of other languages.
//
//     node knowledge.ts build out.json  docs/reference/*.md docs/errors/*.md std prelude/…
//
// builds the site's chat/knowledge.json (website/build.sh); the gate fetches it and
// adds the Markdown files of its own folder (GATE_KNOWLEDGE_DIR: the packages).

import {readdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {basename, join, relative} from 'node:path';
import {fileURLToPath} from 'node:url';

export interface Chunk {
  /** Where it comes from, as docs/reference/03-types.md or std.csv. */
  readonly source: string;
  /** Its headings, as "Types › Optionals". */
  readonly title: string;
  readonly text: string;
}

/** The longest section; a longer one is cut at blank lines outside code. */
const MAX_CHUNK = 3500;

/** Markdown cut at its headings (#, ##, ###), never inside a code block. */
export function chunkMarkdown(source: string, md: string): Chunk[] {
  const out: Chunk[] = [];
  const heads: string[] = [];
  let lines: string[] = [];
  let fence = false;
  const flush = () => {
    const text = lines.join('\n').trim();
    lines = [];
    if (!text) return;
    const title = heads.filter(Boolean).join(' › ') || source;
    for (const piece of split(text)) out.push({source, title, text: piece});
  };
  for (const line of md.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    const h = fence ? null : /^(#{1,3})\s+(.*)$/.exec(line);
    if (h) {
      flush();
      const level = h[1]!.length;
      heads.length = level;
      heads[level - 1] = h[2]!.trim();
      continue;
    }
    lines.push(line);
  }
  flush();
  return out;
}

/** A long section in pieces of at most MAX_CHUNK, cut at blank lines outside code. */
function split(text: string): string[] {
  if (text.length <= MAX_CHUNK) return [text];
  const out: string[] = [];
  let cur: string[] = [];
  let size = 0;
  let fence = false;
  for (const line of text.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    if (!fence && line.trim() === '' && size > MAX_CHUNK * 0.6) {
      out.push(cur.join('\n').trim());
      cur = [];
      size = 0;
      continue;
    }
    cur.push(line);
    size += line.length + 1;
  }
  if (cur.join('').trim()) out.push(cur.join('\n').trim());
  return out;
}

/** The API of a suraes file: its module comment (//!) and each documented
 *  declaration (///) with its signature, under its struct or extend. */
export function chunkSuraes(file: string, src: string): Chunk[] {
  const out: Chunk[] = [];
  let module = file;
  const top: string[] = [];
  let doc: string[] = [];
  let owner = '';
  const publicOnly = /^public\s/m.test(src);
  for (const raw of src.split('\n')) {
    const line = raw.trimEnd();
    const t = line.trim();
    // prelude/std.sur: `// ---------- std.json` starts the declarations of a module
    const part = /^\/\/ -{3,} (std\.[\w.]+)\s*$/.exec(t);
    if (part) {
      module = part[1]!;
      owner = '';
      continue;
    }
    if (t.startsWith('//!')) {
      top.push(t.slice(3).replace(/^ /, ''));
      continue;
    }
    if (t.startsWith('///')) {
      doc.push(t.slice(3).replace(/^ /, ''));
      continue;
    }
    const indented = /^\s/.test(line);
    const bare = t.replace(/^@\w+(\([^)]*\))?\s*/, '');
    const kind =
      /^(public\s+)?(fun|struct|class|enum|protocol|extension|extend|type|let|var|const|case)\b/.exec(
        bare,
      );
    if (!indented && kind && kind[2] !== 'fun')
      // `extension String {` documents String's methods, `extension std.fs {` the module's
      owner = /^(extension|extend)\b/.test(kind[2]!)
        ? signature(t).replace(/^(extension|extend)\s+/, '')
        : signature(t);
    // an enum's documented cases (`bool(Bool)`)
    const isCase =
      indented && owner.includes('enum ') && /^[a-z]\w*(\(.*\))?$/.test(t);
    // in a library file only what it makes public; the prelude has no `public`
    const shown = kind && (!publicOnly || kind[1]);
    if (doc.length && (shown || isCase)) {
      const sig = signature(t);
      const where = indented && owner && owner !== sig ? `${owner} › ` : '';
      out.push({
        source: module,
        title: `${module} › ${where}${sig}`,
        text: `\`\`\`suraes\n${sig}\n\`\`\`\n${doc.join('\n').trim()}`,
      });
    }
    if (t !== '' && !t.startsWith('@')) doc = [];
  }
  const about = top.join('\n').trim();
  if (about) out.unshift({source: file, title: file, text: about});
  return out;
}

/** The declaration's first line, its name as programs write it: lowerCamelCase for
 *  functions (`fun debug_assert` is called `debugAssert`), without the `_` of a
 *  keyword (`take_`). */
export function signature(line: string): string {
  return line
    .replace(/\s*\{\s*$/, '')
    .trim()
    .replace(/\b(fun\s+)([a-z][A-Za-z0-9_]*)/, (_, f: string, name: string) => {
      const bare = name.endsWith('_') ? name.slice(0, -1) : name;
      return (
        f + bare.replace(/_([a-z0-9])/g, (_m, c: string) => c.toUpperCase())
      );
    });
}

// ---------- search ----------

const STOP = new Set(
  (
    'a an and are as at be by can do does for from how i in is it its me my of on or ' +
    'please show that the this to use using want what when where which why with ' +
    'you your suraes code program example ' +
    'ada aja apa bagaimana bikin bisa buat buatkan cara caranya dan dari dengan di ' +
    'dong gimana ini itu jadi juga ke kalau kalo mau mana pakai pake per saya tolong ' +
    'untuk yang ya yaa'
  ).split(' '),
);

/** Indonesian words of programming questions, in the documentation's English. */
const SAME: ReadonlyMap<string, string> = new Map(
  Object.entries({
    baca: 'read',
    membaca: 'read',
    tulis: 'write',
    menulis: 'write',
    simpan: 'write save',
    teks: 'text string',
    baris: 'line',
    kata: 'word',
    huruf: 'char letter',
    hitung: 'count',
    menghitung: 'count',
    jumlah: 'sum count',
    rata: 'average mean',
    urut: 'sort',
    urutkan: 'sort sorted',
    mengurutkan: 'sort',
    daftar: 'list',
    angka: 'number int',
    bilangan: 'number int',
    acak: 'random',
    tanggal: 'date',
    waktu: 'time',
    jam: 'time',
    besar: 'upper',
    kecil: 'lower',
    gabung: 'join',
    gabungkan: 'join',
    pisah: 'split',
    pisahkan: 'split',
    potong: 'split slice',
    cari: 'find search contains',
    hapus: 'remove delete',
    tambah: 'add append push',
    tambahkan: 'add append push',
    ulang: 'loop repeat',
    perulangan: 'loop for while',
    fungsi: 'function fun',
    kelas: 'class',
    galat: 'error',
    kesalahan: 'error',
    berkas: 'file',
    folder: 'dir directory',
    jalankan: 'run',
    unduh: 'download http get',
    kirim: 'send post',
    koneksi: 'connect connection',
    sambung: 'connect',
    tabel: 'table',
    kamus: 'map dictionary',
    himpunan: 'set',
    paralel: 'spawn task',
    bersamaan: 'spawn task concurrency',
    saluran: 'channel',
    kunci: 'key lock',
    nilai: 'value',
    kosong: 'empty',
    ubah: 'convert change',
    parsing: 'parse',
    objek: 'object',
    antrian: 'queue',
    tumpukan: 'stack',
    peta: 'map',
  }),
);

/** One form of a word: `lines` is `line`, `sorted` is not changed. */
function stem(w: string): string {
  return w.length > 3 && w.endsWith('s') && !w.endsWith('ss')
    ? w.slice(0, -1)
    : w;
}

/** The words of a text: lowercase, and the parts of camelCase and snake_case names. */
export function words(text: string): string[] {
  const out: string[] = [];
  const add = (w: string) => {
    if (w.length < 2 || STOP.has(w)) return;
    const same = SAME.get(w);
    if (same) out.push(...same.split(' '));
    else out.push(stem(w));
  };
  for (const w of text.match(/[A-Za-z_][A-Za-z0-9_]*|\d+/g) ?? []) {
    add(w.toLowerCase());
    const parts = w
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .split(/[_ ]+/)
      .map(p => p.toLowerCase());
    if (parts.length > 1) parts.forEach(add);
  }
  return out;
}

/** The sections and their words, to find the ones that answer a question. */
export class Knowledge {
  readonly chunks: readonly Chunk[];
  private readonly terms: Map<string, number>[];
  private readonly lengths: number[];
  private readonly df = new Map<string, number>();
  private readonly avg: number;

  constructor(chunks: readonly Chunk[]) {
    this.chunks = chunks;
    this.terms = chunks.map(c => {
      const tf = new Map<string, number>();
      // the title counts three times: a section about `map` is named so
      for (const w of [
        ...words(c.title),
        ...words(c.title),
        ...words(c.title),
        ...words(c.text),
      ])
        tf.set(w, (tf.get(w) ?? 0) + 1);
      return tf;
    });
    this.lengths = this.terms.map(tf =>
      [...tf.values()].reduce((a, b) => a + b, 0),
    );
    for (const tf of this.terms)
      for (const w of tf.keys()) this.df.set(w, (this.df.get(w) ?? 0) + 1);
    this.avg =
      this.lengths.reduce((a, b) => a + b, 0) / Math.max(1, chunks.length);
  }

  /** The best sections for `query`, best first, that fit in `budget` characters. */
  search(query: string, budget: number, most = 12): Chunk[] {
    const q = [...new Set(words(query))];
    if (q.length === 0) return [];
    const n = this.chunks.length;
    const scored: {i: number; s: number}[] = [];
    for (let i = 0; i < n; i++) {
      const tf = this.terms[i]!;
      let s = 0;
      for (const w of q) {
        const f = tf.get(w);
        if (!f) continue;
        const df = this.df.get(w)!;
        const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
        s +=
          (idf * f * 2.2) /
          (f + 1.2 * (0.25 + 0.75 * (this.lengths[i]! / this.avg)));
      }
      if (s > 0) scored.push({i, s});
    }
    scored.sort((a, b) => b.s - a.s);
    const out: Chunk[] = [];
    let used = 0;
    for (const {i} of scored) {
      const c = this.chunks[i]!;
      const size = c.title.length + c.text.length + 40;
      if (used + size > budget) continue;
      out.push(c);
      used += size;
      if (out.length >= most) break;
    }
    return out;
  }

  /** The sections for `query` as text for the system message, or "" if none. */
  context(query: string, budget: number): string {
    const found = this.search(query, budget);
    if (found.length === 0) return '';
    return (
      'Sections of the suraes documentation that match the question (the reference, the standard library, the packages). Follow them: names, signatures and imports as written here.\n\n' +
      found.map(c => `### ${c.title}\n(${c.source})\n\n${c.text}`).join('\n\n')
    );
  }
}

/** The sections of a folder's Markdown files (the gate's own: the packages). */
export function readFolder(dir: string): Chunk[] {
  let names: string[];
  try {
    names = readdirSync(dir)
      .filter(n => n.endsWith('.md'))
      .sort();
  } catch {
    return [];
  }
  return names.flatMap(n =>
    chunkMarkdown(basename(n, '.md'), readFileSync(join(dir, n), 'utf8')),
  );
}

// ---------- build the site's knowledge.json ----------

function walk(path: string): string[] {
  if (statSync(path).isDirectory())
    return readdirSync(path)
      .sort()
      .flatMap(n => walk(join(path, n)));
  return [path];
}

/** The sections of files and folders: Markdown by heading, suraes by declaration. */
export function build(paths: readonly string[], root = '.'): Chunk[] {
  const out: Chunk[] = [];
  for (const p of paths.flatMap(walk)) {
    const rel = relative(root, p);
    const text = readFileSync(p, 'utf8');
    if (p.endsWith('.md')) out.push(...chunkMarkdown(rel, text));
    else if (p.endsWith('.sur')) {
      const module = rel.startsWith('prelude/')
        ? 'built in'
        : rel.replace(/\.sur$/, '').replace(/\//g, '.');
      out.push(...chunkSuraes(module, text));
    }
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, outFile, ...paths] = process.argv.slice(2);
  if (cmd !== 'build' || !outFile || paths.length === 0) {
    console.error('usage: node knowledge.ts build out.json file|dir…');
    process.exit(2);
  }
  const chunks = build(paths);
  writeFileSync(outFile, JSON.stringify({chunks}));
  console.log(`knowledge: ${chunks.length} sections → ${outFile}`);
}
