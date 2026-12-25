// The public chat's page: the composition root. It defines the view's elements, makes
// the page's parts (the server's models, the history and its sidebar, the runs, the
// settings), and connects <sx-chat> to the page's host through an in-page channel.

import type {HostMessage, Session} from '../../chat-core/src/index.ts';
import {LocalChannel, SxChat, defineElements} from '../../chat-ui/src/index.ts';
import {PageRuns} from './code-runs.ts';
import {showPlayground, showSettings} from './dialogs.ts';
import {ChatAgent} from './chat-agent.ts';
import {fetchModels} from './models.ts';
import {openIndexedStore} from './session-store.ts';
import {Sidebar} from './sidebar.ts';
import {WebHost} from './web-host.ts';

/** The site's root, from this page (chat/). */
const SITE = new URL('../', location.href);

function newSession(): Session {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    title: '',
    created: now,
    updated: now,
    model: '',
    turns: [],
  };
}

/** The chat server (the gate before 9router), from the page:
 *  <meta name="suraes-chat-api" content="https://host/v1">. */
function chatApi(): string {
  const meta = document.querySelector('meta[name="suraes-chat-api"]');
  return meta?.getAttribute('content') ?? '';
}

async function main(): Promise<void> {
  defineElements();
  const chat = document.querySelector('sx-chat');
  if (!(chat instanceof SxChat)) return;
  const store = await openIndexedStore();
  const api = chatApi();
  // the view's messages arrive after the current one is handled, as from a webview;
  // the first comes after this function has made the host below
  const channel = new LocalChannel(m =>
    queueMicrotask(() => void host.onMessage(m)),
  );
  const post = (m: HostMessage) => queueMicrotask(() => channel.send(m));
  const openSettings = () =>
    showSettings(
      {models: host.models, model: host.modelId, used: host.used},
      {chooseModel: id => host.chooseModel(id)},
    );
  const host: WebHost = new WebHost({
    post,
    store,
    local: localStorage,
    makeAgent: model => new ChatAgent(api, model),
    models: () =>
      api
        ? fetchModels(api)
        : Promise.reject(new Error('The chat server is not set up yet')),
    runs: new PageRuns(new URL('play/worker.mjs', SITE), post, (hash, closed) =>
      showPlayground(new URL(`play/${hash}`, SITE).href, closed),
    ),
    openSettings,
    copy: text => navigator.clipboard.writeText(text),
    openLink: url => void window.open(url, '_blank', 'noopener'),
    newSession,
    changed: () => void sidebar.draw(),
  });
  const byId = (id: string) =>
    document.getElementById(id) ?? document.createElement('div');
  const sidebar = new Sidebar(
    {
      side: byId('side'),
      list: byId('recent'),
      toggles: [byId('side-close'), byId('side-open')],
      scrim: byId('scrim'),
    },
    {
      list: () => store?.list() ?? Promise.resolve([]),
      current: () => host.session.id,
      open: id => void host.openSession(id),
      delete: id => host.deleteSession(id),
    },
  );
  for (const id of ['new', 'new-top'])
    byId(id).addEventListener('click', () => {
      host.newConversation();
      sidebar.closeOnNarrow();
    });
  if (!store) byId('recent').setAttribute('hidden', '');
  void sidebar.draw();
  chat.connect(channel);
}

void main();
