// The public chat's page: the composition root. It defines the view's elements, makes
// the page's parts (the key, the models, the history, the runs, the dialogs), and
// connects <sx-chat> to the page's host through an in-page channel.

import type {HostMessage, Session} from '../../chat-core/src/index.ts';
import {LocalChannel, SxChat, defineElements} from '../../chat-ui/src/index.ts';
import {PageRuns} from './code-runs.ts';
import {showHistory, showSettings} from './dialogs.ts';
import {fetchFreeModels} from './models.ts';
import {OpenRouterAgent} from './openrouter-agent.ts';
import {finishSignIn, saveKey, savedKey, signInUrl} from './openrouter-key.ts';
import {openIndexedStore} from './session-store.ts';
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

/** This page's address without the sign-in's code. */
function pageUrl(): string {
  return location.origin + location.pathname;
}

async function main(): Promise<void> {
  defineElements();
  const chat = document.querySelector('sx-chat');
  if (!(chat instanceof SxChat)) return;
  // OpenRouter sent the visitor back with a code: it becomes the key
  const code = new URLSearchParams(location.search).get('code');
  let signInProblem = '';
  if (code) {
    history.replaceState(null, '', pageUrl());
    try {
      saveKey(localStorage, await finishSignIn(code, sessionStorage));
    } catch (err) {
      signInProblem = (err as Error).message;
    }
  }
  const store = await openIndexedStore();
  let system: Promise<string> | undefined;
  // the view's messages arrive after the current one is handled, as from a webview;
  // the first comes after this function has made the host below
  const channel = new LocalChannel(m =>
    queueMicrotask(() => void host.onMessage(m)),
  );
  const post = (m: HostMessage) => queueMicrotask(() => channel.send(m));
  const openSettings = () =>
    showSettings(
      {
        keyEnd: savedKey(localStorage).slice(-4),
        models: host.models,
        model: host.modelId ?? '',
      },
      {
        signIn: () =>
          void signInUrl(pageUrl(), sessionStorage).then(u =>
            location.assign(u),
          ),
        saveKey: key => {
          saveKey(localStorage, key);
          host.restart();
        },
        forgetKey: () => {
          saveKey(localStorage, '');
          host.restart();
        },
        chooseModel: id => host.chooseModel(id),
      },
    );
  const host: WebHost = new WebHost({
    post,
    store,
    local: localStorage,
    makeAgent: (key, model, sys) => new OpenRouterAgent(key, model, sys),
    models: () => fetchFreeModels(),
    system: () =>
      (system ??= fetch(new URL('llms-full.txt', SITE)).then(r => {
        if (!r.ok) throw new Error(`llms-full.txt did not load (${r.status})`);
        return r.text();
      })),
    runs: new PageRuns(new URL('play/worker.mjs', SITE), post),
    openSettings,
    copy: text => navigator.clipboard.writeText(text),
    openLink: url => void window.open(url, '_blank', 'noopener'),
    newSession,
  });
  document
    .getElementById('new')
    ?.addEventListener('click', () => host.newConversation());
  document.getElementById('settings')?.addEventListener('click', openSettings);
  document.getElementById('history')?.addEventListener('click', () => {
    if (!store) return;
    showHistory(host.session.id, {
      list: () => store.list(),
      open: id => void host.openSession(id),
      delete: id => host.deleteSession(id),
    });
  });
  if (!store) document.getElementById('history')?.setAttribute('hidden', '');
  chat.connect(channel);
  if (signInProblem) alert(`Sign-in: ${signInProblem}`);
}

void main();
