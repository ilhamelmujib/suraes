// The programs of an answer, checked with the compiler before the visitor reads them as
// done: the page compiles each one in the playground's worker (suraes check), shows
// the result under the answer, and, when the compiler finds errors, asks the model
// for a corrected program, at most MAX_FIXES times in a row. Pure functions here; the
// host (web-host.ts) runs them.

/** How many times in a row the model is asked to correct its program. */
export const MAX_FIXES = 2;

/** The longest compiler output sent back to the model, in characters. */
const MAX_ERRORS = 3000;

/** A program of an answer that the compiler can check on the page. */
export interface Program {
  /** Its place among the answer's suraes blocks, from 1. */
  readonly index: number;
  readonly code: string;
}

/** The suraes blocks of `text` that are whole programs (a `main`) and import only the
 *  standard library and `ui`: the page has no other package, and a fragment is not a
 *  program. */
export function programs(text: string): Program[] {
  const out: Program[] = [];
  /** The block being read: its fence, and its lines if it is suraes. */
  let block: {fence: string; lines: string[] | null} | null = null;
  let index = 0;
  for (const line of text.split('\n')) {
    if (block === null) {
      const open = /^\s*(`{3,}|~{3,})\s*([\w-]*)/.exec(line);
      if (!open) continue;
      const lang = open[2]!.toLowerCase();
      block = {
        fence: open[1]!,
        lines: lang === 'suraes' || lang === 'sur' ? [] : null,
      };
      continue;
    }
    const close = /^\s*(`{3,}|~{3,})\s*$/.exec(line)?.[1];
    if (
      close &&
      close[0] === block.fence[0] &&
      close.length >= block.fence.length
    ) {
      if (block.lines) {
        index++;
        const code = block.lines.join('\n');
        if (wholeProgram(code)) out.push({index, code: `${code}\n`});
      }
      block = null;
      continue;
    }
    block.lines?.push(line);
  }
  return out;
}

function wholeProgram(code: string): boolean {
  if (!/\b(fun|fn)\s+main\s*\(/.test(code)) return false;
  for (const m of code.matchAll(/^\s*import\s+([\w.]+)/gm))
    if (!/^(std|pkg\.ui)(\.|$)/.test(m[1]!)) return false;
  return true;
}

/** A program the compiler rejected, with its messages. */
export interface Failure {
  readonly program: Program;
  readonly output: string;
}

/** The step's title: what is checked. */
export function checkTitle(count: number): string {
  return count === 1 ? 'the program' : `${count} programs`;
}

/** The step's result: that it compiles, or the compiler's messages. `left`: how many
 *  more corrections the model will be asked for. */
export function checkResult(
  count: number,
  failures: readonly Failure[],
  left: number,
): string {
  if (failures.length === 0)
    return count === 1 ? 'It compiles ✓' : `All ${count} compile ✓`;
  const what =
    left > 0
      ? 'The compiler found errors: the model corrects them'
      : 'The compiler still finds errors';
  return `${what}\n\n${errorsOf(failures, count)}`;
}

/** The message that asks the model to correct its program (`attempt` of MAX_FIXES). */
export function fixRequest(
  failures: readonly Failure[],
  count: number,
  attempt: number,
): string {
  return (
    `Automatic check ${attempt} of ${MAX_FIXES}: the suraes compiler of this page rejected the code above.\n\n` +
    `${errorsOf(failures, count)}\n\n` +
    'Correct it from the documentation in your instructions (names, signatures, imports) and write the whole corrected program again, in a suraes block, with no other program.'
  );
}

function errorsOf(failures: readonly Failure[], count: number): string {
  const text = failures
    .map(f => {
      const head = count > 1 ? `Program ${f.program.index}:\n` : '';
      return `${head}${f.output.trim() || 'it does not compile'}`;
    })
    .join('\n\n');
  const cut =
    text.length > MAX_ERRORS ? `${text.slice(0, MAX_ERRORS)}\n…` : text;
  return '```text\n' + cut + '\n```';
}
