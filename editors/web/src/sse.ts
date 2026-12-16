// Server-sent events, as OpenRouter streams an answer: `data: …` lines, events split
// by blank lines, `:` comments (keep-alives such as `: OPENROUTER PROCESSING`), and
// `data: [DONE]` at the end.

/** Reads a stream of text pieces; `onData` gets each event's data. */
export class SseReader {
  private rest = '';
  private data: string[] = [];
  private readonly onData: (data: string) => void;

  constructor(onData: (data: string) => void) {
    this.onData = onData;
  }

  /** A piece of the stream, cut anywhere. */
  push(text: string): void {
    this.rest += text;
    let i;
    while ((i = this.rest.indexOf('\n')) >= 0) {
      const line = this.rest.slice(0, i).replace(/\r$/, '');
      this.rest = this.rest.slice(i + 1);
      this.line(line);
    }
  }

  /** The end of the stream: an event not yet ended by a blank line ends here. */
  end(): void {
    if (this.rest) this.line(this.rest.replace(/\r$/, ''));
    this.rest = '';
    this.line('');
  }

  private line(line: string): void {
    if (line === '') {
      if (this.data.length > 0) this.onData(this.data.join('\n'));
      this.data = [];
    } else if (line.startsWith(':')) {
      // a comment: a keep-alive
    } else if (line.startsWith('data:')) {
      this.data.push(line.slice(5).replace(/^ /, ''));
    }
  }
}
