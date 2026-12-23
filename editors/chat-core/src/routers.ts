// The strategies of 9Router's combos, as the chats name them: "9Router · Fallback" and
// what it does. The editor's model picker shows the combos of the 9router on this
// machine so (the page has the same names from its gate, GATE_MODELS). Pure data: no
// DOM, Node or VS Code.

/** How a combo of 9Router chooses among its models. */
export type Strategy = 'fallback' | 'round-robin' | 'smart' | 'fusion';

/** A strategy: its name for people, and what it does. */
export interface StrategyInfo {
  readonly name: string;
  readonly description: string;
}

export const STRATEGIES: Readonly<Record<Strategy, StrategyInfo>> = {
  fallback: {
    name: 'Fallback',
    description:
      'Tries the models in order and moves to the next only when one fails. Steady and quick: the default.',
  },
  'round-robin': {
    name: 'Round Robin',
    description:
      'Takes the models in turn, one for each message, to spread the load. Speed and style change from one message to the next.',
  },
  smart: {
    name: 'Smart Router',
    description:
      'A small model reads your message first and picks the model of the list that suits it best.',
  },
  fusion: {
    name: 'Fusion',
    description:
      'Several models answer the same message and a judge merges their answers into one. Often the best answer, but the slowest.',
  },
};

/** The strategy of 9Router's setting (`fallbackStrategy`); none is fallback. */
export function strategyOf(setting: unknown): Strategy {
  return typeof setting === 'string' && setting in STRATEGIES
    ? (setting as Strategy)
    : 'fallback';
}

/** A combo's name for people: "9Router · Round Robin". */
export function strategyLabel(s: Strategy): string {
  return `9Router · ${STRATEGIES[s].name}`;
}
