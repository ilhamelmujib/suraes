// Markdown to HTML for the chat: the subset that models write (paragraphs, headings,
// lists, quotes, tables, rules, fenced code, inline code, bold, italic, links). Text is
// escaped first, so a reply cannot add HTML of its own; links are http(s) only. A code
// block that is not closed yet (an answer being written) is shown as far as it goes.

/* eslint-disable no-control-regex -- \u0000 marks where inline code goes back */

export function escape(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const KEYWORDS: Record<string, string> = {
  suraes:
    'if else for while loop when match select break continue return defer in do fun struct enum protocol class typealias type let var const import extension public static mutating take inout dyn arena scope spawn par unsafe where as true false nil some ok err self Self',
  python:
    'def class if elif else for while return import from as with try except finally raise pass break continue lambda yield in is not and or None True False self async await global nonlocal',
  javascript:
    'function const let var if else for while return import from export class new this try catch finally throw async await of in typeof instanceof null undefined true false switch case break continue default',
  rust: 'fn let mut if else for while loop match return use mod pub struct enum impl trait self Self true false as in where const static unsafe async await move ref',
  go: 'func package import var const type struct interface if else for range return go defer chan map select switch case default break continue nil true false',
  c: 'int char float double void if else for while return struct typedef const static unsigned long short sizeof switch case break continue default include define NULL true false',
  sh: 'if then else fi for do done while case esac function return export local in echo',
};
const ALIASES: Record<string, string> = {
  sur: 'suraes',
  py: 'python',
  js: 'javascript',
  ts: 'javascript',
  typescript: 'javascript',
  rs: 'rust',
  golang: 'go',
  cpp: 'c',
  'c++': 'c',
  bash: 'sh',
  zsh: 'sh',
  shell: 'sh',
  console: 'sh',
};

/** Colors a code block: comments, strings, numbers, and the language's keywords. */
export function highlight(code: string, lang: string): string {
  const l = ALIASES[lang] || lang;
  const words = new Set((KEYWORDS[l] || '').split(' ').filter(Boolean));
  const hash = l === 'python' || l === 'sh';
  const re = hash
    ? /(#[^\n]*)|("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?)|(\b\d[\d_]*(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)/g
    : /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)'?)|(\b\d[\d_]*(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)/g;
  let out = '';
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(code)) !== null) {
    out += escape(code.slice(last, m.index));
    const t = escape(m[0]);
    if (m[1]) out += `<span class="tok-c">${t}</span>`;
    else if (m[2]) out += `<span class="tok-s">${t}</span>`;
    else if (m[3]) out += `<span class="tok-n">${t}</span>`;
    else if (m[4] && words.has(m[4])) out += `<span class="tok-k">${t}</span>`;
    else if (/^[A-Z]/.test(m[4] ?? ''))
      out += `<span class="tok-t">${t}</span>`;
    else out += t;
    last = re.lastIndex;
  }
  return out + escape(code.slice(last));
}

/** Inline markup of escaped text: code, bold, italic, links. */
function inline(text: string): string {
  const codes: string[] = [];
  let s = text.replace(/`([^`\n]+)`/g, (_, c: string) => {
    codes.push(`<code>${escape(c)}</code>`);
    return `\u0000${codes.length - 1}\u0000`;
  });
  s = escape(s);
  s = s.replace(
    /\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/g,
    '<a href="$2" data-link="$2">$1</a>',
  );
  s = s.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*\w])\*(\S(?:[^*\n]*\S)?)\*(?!\w)/g, '$1<em>$2</em>');
  s = s.replace(/(^|[^_\w])_(\S(?:[^_\n]*\S)?)_(?!\w)/g, '$1<em>$2</em>');
  return s.replace(
    /\u0000(\d+)\u0000/g,
    (_, i: string) => codes[Number(i)] ?? '',
  );
}

/** A table's cells. */
function cells(row: string): string[] {
  return row
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map(c => c.trim());
}

/** Blocks of text without fences. */
function blocks(text: string): string {
  const lines = text.split('\n');
  let html = '';
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    let m: RegExpExecArray | null;
    if ((m = /^(#{1,6})\s+(.*)$/.exec(line))) {
      const n = Math.min(m[1].length + 2, 6);
      html += `<h${n}>${inline(m[2])}</h${n}>`;
      i++;
    } else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) {
      html += '<hr>';
      i++;
    } else if (/^\s*>/.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i]))
        quote.push(lines[i++].replace(/^\s*>\s?/, ''));
      html += `<blockquote>${blocks(quote.join('\n'))}</blockquote>`;
    } else if (/^\s*([-*+]|\d+[.)])\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]\s+/.test(line);
      const items: string[] = [];
      while (i < lines.length && lines[i].trim()) {
        const l = lines[i];
        if (
          /^\s*([-*+]|\d+[.)])\s+/.test(l) &&
          (l.search(/\S/) <= 1 || items.length === 0)
        ) {
          items.push(l.replace(/^\s*([-*+]|\d+[.)])\s+/, ''));
        } else if (items.length) {
          items[items.length - 1] += '\n' + l.trim();
        }
        i++;
      }
      const tag = ordered ? 'ol' : 'ul';
      html += `<${tag}>${items.map(it => `<li>${inline(it).replace(/\n/g, '<br>')}</li>`).join('')}</${tag}>`;
    } else if (
      line.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])
    ) {
      const head = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim())
        rows.push(cells(lines[i++]));
      html +=
        '<table><thead><tr>' +
        head.map(c => `<th>${inline(c)}</th>`).join('') +
        '</tr></thead><tbody>';
      html +=
        rows
          .map(
            r =>
              '<tr>' + r.map(c => `<td>${inline(c)}</td>`).join('') + '</tr>',
          )
          .join('') + '</tbody></table>';
    } else {
      const para: string[] = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^(#{1,6})\s/.test(lines[i]) &&
        !/^\s*>/.test(lines[i]) &&
        !(para.length && /^\s*([-*+]|\d+[.)])\s+/.test(lines[i]))
      ) {
        para.push(lines[i++]);
      }
      html += `<p>${para.map(inline).join('<br>')}</p>`;
    }
  }
  return html;
}

/**
 * The HTML of a reply. Code blocks become `<div class="code" data-lang data-index>`
 * with a header for the panel's buttons; `codes` gets their text.
 */
export function render(src: string, codes?: string[]): string {
  const out: string[] = [];
  const list = codes || [];
  const lines = src.replace(/\r\n/g, '\n').split('\n');
  let text: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const m = /^\s*(`{3,}|~{3,})\s*([\w+#.-]*)\s*$/.exec(lines[i]);
    if (!m) {
      text.push(lines[i++]);
      continue;
    }
    out.push(blocks(text.join('\n')));
    text = [];
    const fence = m[1];
    const lang = m[2].toLowerCase();
    const body: string[] = [];
    i++;
    let closed = false;
    while (i < lines.length) {
      if (
        lines[i].trim().startsWith(fence) &&
        lines[i].trim().replace(/[`~]/g, '') === ''
      ) {
        closed = true;
        i++;
        break;
      }
      body.push(lines[i++]);
    }
    const code = body.join('\n');
    list.push(code);
    const label = lang || 'text';
    out.push(
      `<div class="code${closed ? '' : ' open'}" data-index="${list.length - 1}" data-lang="${escape(lang)}">` +
        `<div class="code-head"><span class="lang">${escape(label)}</span><span class="code-actions"></span></div>` +
        `<pre><code>${highlight(code, lang)}</code></pre></div>`,
    );
  }
  out.push(blocks(text.join('\n')));
  return out.join('');
}
