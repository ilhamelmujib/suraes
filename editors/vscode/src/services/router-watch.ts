// Which models answer Hermes while it answers: 9router's log is read every few seconds,
// and a `routed` event is made when the models changed.

import type {RoutedEvent} from '../../../chat-core/src/index.ts';
import {routedSince, tally} from './router-models.ts';
import type {Router} from './router-models.ts';

/** How often 9router's log is read while Hermes answers. */
const EVERY_MS = 2000;

/** Reading 9router's log during one answer. */
export class RouterWatch {
  private readonly router: Router;
  private readonly since = new Date(Date.now() - 500).toISOString();
  private shown = '';
  private reading = false;
  private timer: ReturnType<typeof setInterval> | undefined;

  /** Starts reading; `onRouted` gets each change of the models. (A little before now:
   *  the clocks are the same machine's, but the request may start first.) */
  constructor(router: Router, onRouted: (e: RoutedEvent) => void) {
    this.router = router;
    this.timer = setInterval(() => {
      if (this.reading) return;
      this.reading = true;
      void this.read().then(routed => {
        this.reading = false;
        if (routed && this.timer) onRouted(routed);
      });
    }, EVERY_MS);
  }

  /** Stops reading. */
  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
  }

  /** The `routed` event of the requests since the watch began, if they are new to it
   *  (or `always`, for the one kept with the answer). */
  async read(always = false): Promise<RoutedEvent | undefined> {
    const rows = await routedSince(this.router, this.since);
    const last = rows[rows.length - 1];
    if (!last) return undefined;
    const models = tally(rows);
    const key = JSON.stringify(models);
    if (key === this.shown && !always) return undefined;
    this.shown = key;
    return {type: 'routed', models, latest: last.model};
  }
}
