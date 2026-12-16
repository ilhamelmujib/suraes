// OpenRouter's free models (ids ending in `:free`), for the visitor to choose from.

import {OPENROUTER_API} from './openrouter-agent.ts';
import type {RouterModel} from './openrouter-agent.ts';

/** Models that write suraes well, the best first, when they are still free. */
const PREFERRED = ['z-ai/glm-5.3:free', 'google/gemma-4-31b-it:free'];

interface Listed {
  id?: string;
  name?: string;
  context_length?: number;
  architecture?: {input_modalities?: string[]};
}

/** The free models of OpenRouter's list, the preferred first, then the larger context. */
export function freeModels(listed: readonly Listed[]): RouterModel[] {
  const free = listed
    .filter(m => typeof m.id === 'string' && m.id.endsWith(':free'))
    .map(m => ({
      id: m.id as string,
      name: (m.name || (m.id as string)).replace(/\s*\(free\)\s*$/i, ''),
      context: m.context_length || 8192,
      images: Boolean(m.architecture?.input_modalities?.includes('image')),
    }));
  const rank = (m: RouterModel) => {
    const i = PREFERRED.indexOf(m.id);
    return i < 0 ? PREFERRED.length : i;
  };
  return free.sort((a, b) => rank(a) - rank(b) || b.context - a.context);
}

/** Fetches the list (it needs no key). */
export async function fetchFreeModels(
  fetchFn: typeof fetch = (...a) => fetch(...a),
): Promise<RouterModel[]> {
  const res = await fetchFn(`${OPENROUTER_API}/models`);
  if (!res.ok)
    throw new Error(`OpenRouter's list of models did not load (${res.status})`);
  const body = (await res.json()) as {data?: Listed[]};
  return freeModels(body.data ?? []);
}
