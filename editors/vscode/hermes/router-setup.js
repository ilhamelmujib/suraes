// Prepares 9router for Hermes, with 9router's own client (its local API, authorized by
// the token files in ~/.9router): a key for Hermes, and a combo of its free models.
// Run with the node of 9router: node router-setup.js <9router package folder> <JSON options>
// Writes one JSON line: {ok, key, combo, models, created: {key, combo}} or {ok: false, error}.
// The key is written only to stdout, read by the extension, which keeps it in ~/.hermes/.env.

'use strict';

const path = require('path');

async function main() {
  const [pkg, json] = process.argv.slice(2);
  const o = JSON.parse(json || '{}');
  const api = require(path.join(pkg, 'src', 'cli', 'api', 'client.js'));
  if (o.port) api.configure({ port: o.port });
  const check = (r, what) => {
    if (!r || !r.success) throw new Error(`${what}: ${(r && r.error) || 'no answer from 9router'}`);
    return r.data || {};
  };

  // requests without a key are refused (9router listens on the network too)
  const settings = check(await api.getSettings(), 'settings');
  if (settings.requireApiKey === false) check(await api.updateSettings({ requireApiKey: true }), 'requiring keys');

  const created = { key: false, combo: false };
  const keys = check(await api.getApiKeys(), 'keys').keys || [];
  let key = keys.find((k) => k.name === o.keyName);
  if (!key) {
    key = check(await api.createApiKey(o.keyName), 'a new key');
    created.key = true;
  }

  // the free models that call tools and hold Hermes's 64K context, those preferred first
  const listed = check(await api.getAvailableModels(), 'models');
  const all = (listed.models || listed.data || (Array.isArray(listed) ? listed : [])).filter((m) => m && m.id);
  // (9router 0.6.5 moved the context length into the capabilities)
  const context = (m) => m.context_length || (m.capabilities && m.capabilities.contextWindow) || 0;
  const fit = (m) => m.capabilities && m.capabilities.tools === true && context(m) >= 64000;
  const free = all.filter((m) => m.id.startsWith('oc/') && fit(m)).map((m) => m.id);
  // A 9router that was just installed lists a few models of its own instead of the ones
  // there are now: then the preferred ones go in unseen (a combo skips one that fails).
  const known = o.prefer.filter((id) => free.includes(id));
  const models = [...(known.length > 0 ? known : o.prefer), ...free.filter((id) => !o.prefer.includes(id))];

  const combos = check(await api.getCombos(), 'combos').combos || [];
  let combo = combos.find((c) => c.name === o.comboName);
  if (!combo) {
    if (models.length === 0) throw new Error('9router lists no free model that calls tools (oc/…): add a provider in its dashboard');
    combo = check(await api.createCombo({ name: o.comboName, models }), 'the combo');
    created.combo = true;
  }
  process.stdout.write(JSON.stringify({ ok: true, key: key.key, combo: combo.name, models: combo.models || models, created }) + '\n');
}

main().catch((err) => {
  process.stdout.write(JSON.stringify({ ok: false, error: err.message }) + '\n');
  process.exitCode = 1;
});
