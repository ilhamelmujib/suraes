// The models the gate offers (gate/gate.ts, GET /models): the suraes server's 9router,
// through the gate, which chooses which of its models the page may use.

import type {RouterModel} from './chat-agent.ts';

interface Listed {
  id?: unknown;
  name?: unknown;
  context?: unknown;
  images?: unknown;
  description?: unknown;
}

/** The gate's list, read field by field. */
export function readModels(listed: readonly Listed[]): RouterModel[] {
  return listed
    .filter(m => typeof m.id === 'string' && m.id !== '')
    .map(m => ({
      id: m.id as string,
      name: typeof m.name === 'string' && m.name ? m.name : (m.id as string),
      context:
        typeof m.context === 'number' && m.context > 0 ? m.context : 32768,
      images: m.images === true,
      ...(typeof m.description === 'string' && m.description
        ? {description: m.description}
        : {}),
    }));
}

/** Fetches the list from the gate at `api` (`https://host/v1`). */
export async function fetchModels(
  api: string,
  fetchFn: typeof fetch = (...a) => fetch(...a),
): Promise<RouterModel[]> {
  const res = await fetchFn(`${api.replace(/\/+$/, '')}/models`);
  if (!res.ok)
    throw new Error(
      `The chat server's list of models did not load (${res.status})`,
    );
  const body = (await res.json()) as {data?: Listed[]};
  return readModels(body.data ?? []);
}
