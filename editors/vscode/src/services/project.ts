// Paths in the open project: the agent names files by their path in it, and nothing
// outside it is opened or read for the agent.

import path from 'node:path';

/** The file of the project at `rel` (a path in it, or in full inside it); undefined for
 *  one outside the project. */
export function projectPath(
  root: string | undefined,
  rel: unknown,
): string | undefined {
  if (!root || typeof rel !== 'string' || !rel) return undefined;
  const inside = path.relative(root, path.resolve(root, rel));
  if (inside.startsWith('..') || path.isAbsolute(inside)) return undefined;
  return path.join(root, inside);
}
