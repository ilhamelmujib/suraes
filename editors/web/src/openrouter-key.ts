// The visitor's OpenRouter key: "Sign in with OpenRouter" (OAuth with PKCE, which
// needs no server: OpenRouter sends the visitor back here with a code, and the page
// trades it for a key), or a key pasted in the settings. The key stays in this
// browser and expires after 30 days.

import {OPENROUTER_API} from './openrouter-agent.ts';

const KEY = 'suraes.chat.openrouterKey';
const VERIFIER = 'suraes.chat.pkceVerifier';

/** Where the key is kept (localStorage on the page; a fake in the tests). */
export interface KeyStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function savedKey(store: KeyStorage): string {
  return store.getItem(KEY) ?? '';
}

export function saveKey(store: KeyStorage, key: string): void {
  if (key) store.setItem(KEY, key.trim());
  else store.removeItem(KEY);
}

function base64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** The address that starts the sign-in; the verifier waits in `session` (this tab). */
export async function signInUrl(
  callback: string,
  session: KeyStorage,
): Promise<string> {
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  session.setItem(VERIFIER, verifier);
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(verifier),
  );
  const q = new URLSearchParams({
    callback_url: callback,
    code_challenge: base64url(new Uint8Array(digest)),
    code_challenge_method: 'S256',
    key_label: 'suraes chat',
    expiration: '30-days',
  });
  return `https://openrouter.ai/auth?${q}`;
}

/** Trades the code OpenRouter sent back for a key. */
export async function finishSignIn(
  code: string,
  session: KeyStorage,
  fetchFn: typeof fetch = (...a) => fetch(...a),
): Promise<string> {
  const verifier = session.getItem(VERIFIER);
  session.removeItem(VERIFIER);
  if (!verifier)
    throw new Error('the sign-in was started in another tab: sign in again');
  const res = await fetchFn(`${OPENROUTER_API}/auth/keys`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({
      code,
      code_verifier: verifier,
      code_challenge_method: 'S256',
    }),
  });
  if (!res.ok)
    throw new Error(
      `OpenRouter did not give a key (${res.status}): sign in again`,
    );
  const {key} = (await res.json()) as {key?: string};
  if (!key) throw new Error('OpenRouter gave no key: sign in again');
  return key;
}
