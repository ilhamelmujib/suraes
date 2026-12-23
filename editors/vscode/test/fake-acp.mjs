#!/usr/bin/env node
// A stand-in for `hermes-here acp` in the tests: answers ACP's initialize, session/new
// and session/prompt; a prompt gets a thought, a tool call and its result, an edit
// permission request (with a diff) and, after its answer, the text of the outcome. A
// prompt `look` with an image is answered `saw image/png`; session/load replays an
// old conversation (which the client must not draw again) and opens that session.

import { createInterface } from 'node:readline';

const out = (m) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...m }) + '\n');
const models = (current) => [
  { id: 'edit_approval_policy', currentValue: 'ask', options: [{ name: 'Default', value: 'ask' }] },
  {
    id: 'model',
    currentValue: current,
    options: [
      { name: 'hermes-combo', value: 'custom:9router:hermes-combo' },
      { name: 'tokenrouter', value: 'custom:9router:tokenrouter' },
      { name: 'OpenRouter · z-ai/glm-5.3', value: 'openrouter:z-ai/glm-5.3' },
    ],
  },
];
const update = (u) => out({ method: 'session/update', params: { sessionId: 's1', update: u } });
let prompt;
let sessions = 0;

let policy = 'ask';
createInterface({ input: process.stdin }).on('line', (line) => {
  const m = JSON.parse(line);
  if (m.method === 'initialize') {
    out({ id: m.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, promptCapabilities: { image: true } } } });
  } else if (m.method === 'session/load') {
    if (m.params.sessionId !== 'old') {
      out({ id: m.id, error: { code: -32002, message: 'no such session' } });
      return;
    }
    update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'replayed' } });
    out({ id: m.id, result: { configOptions: models('openrouter:z-ai/glm-5.3') } });
  }
  else if (m.method === 'session/new') out({ id: m.id, result: { sessionId: 's' + ++sessions, cwd: m.params.cwd, configOptions: models('custom:9router:hermes-combo') } });
  else if (m.method === 'session/set_config_option') {
    if (m.params.configId === 'edit_approval_policy') policy = m.params.value;
    // a model of the list: the session answers with it
    if (m.params.configId === 'model') {
      if (m.params.value.startsWith('refused:')) {
        out({ id: m.id, error: { code: -32602, message: 'unknown provider' } });
        return;
      }
      out({ id: m.id, result: { configOptions: models(m.params.value) } });
      return;
    }
    out({ id: m.id, result: { configOptions: [] } });
  } else if (m.method === 'session/cancel') {
    if (prompt !== undefined) out({ id: prompt, result: { stopReason: 'cancelled' } });
    prompt = undefined;
  } else if (m.method === 'session/prompt') {
    prompt = m.id;
    const text = m.params.prompt.find((p) => p.type === 'text')?.text;
    const image = m.params.prompt.find((p) => p.type === 'image');
    if (text === 'wait') return; // answered by session/cancel
    if (text === 'switch') {
      update({ sessionUpdate: 'config_option_update', configOptions: models('openrouter:z-ai/glm-5.3') });
      out({ id: prompt, result: { stopReason: 'end_turn' } });
      prompt = undefined;
      return;
    }
    if (text === 'look') {
      update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: `saw ${image ? image.mimeType : 'nothing'}` } });
      out({ id: prompt, result: { stopReason: 'end_turn' } });
      prompt = undefined;
      return;
    }
    update({ sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: 'hm' } });
    update({ sessionUpdate: 'tool_call', toolCallId: 'c1', kind: 'read', title: 'read_file: a.txt', locations: [{ path: `${process.cwd()}/src/a.txt`, line: 3 }] });
    update({ sessionUpdate: 'tool_call_update', toolCallId: 'c1', status: 'completed', content: [{ type: 'content', content: { type: 'text', text: 'one' } }] });
    update({ sessionUpdate: 'usage_update', used: 1234, size: 65536 });
    if (policy === 'workspace_session') {
      // Accept Edits: an edit in the project is made without asking
      update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'answer:edited without asking' } });
      out({ id: prompt, result: { stopReason: 'end_turn' } });
      prompt = undefined;
      return;
    }
    out({
      id: 99,
      method: 'session/request_permission',
      params: {
        sessionId: 's1',
        options: [
          { kind: 'allow_once', name: 'Allow once', optionId: 'allow_once' },
          { kind: 'reject_once', name: 'Deny', optionId: 'deny' },
        ],
        toolCall: { kind: 'edit', content: [{ type: 'diff', path: `${process.cwd()}/a.txt`, oldText: 'one\n', newText: 'two\n' }] },
      },
    });
  } else if (m.id === 99) {
    update({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: `answer:${m.result.outcome.optionId}` } });
    out({ id: prompt, result: { stopReason: 'end_turn' } });
    prompt = undefined;
  } else if (m.method) out({ id: m.id, error: { code: -32601, message: 'no' } });
});
