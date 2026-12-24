// In the page of the stage (play/stage/), before its loader: the stage asks for
// https://playground.invalid/next and gets the next tree, and posts to /event what was
// tapped or typed. Both are messages to and from the playground, not requests.
(() => {
  const HOST = 'https://playground.invalid';
  const real = window.fetch.bind(window);
  // the toolkit's loader, a script of the same page, has a `parent` of its own
  const page = window.parent;
  let tree = null; // the newest tree the stage has not taken
  let waiting = null;
  window.fetch = (url, init) => {
    if (url === `${HOST}/next`) {
      return new Promise((ok) => {
        waiting = () => { ok(new Response(tree)); tree = null; waiting = null; };
        if (tree !== null) waiting();
      });
    }
    if (url === `${HOST}/event`) {
      page.postMessage({ stage: 'event', line: new TextDecoder().decode(init.body) }, location.origin);
      return Promise.resolve(new Response('ok'));
    }
    return real(url, init);
  };
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || e.source !== page || typeof e.data?.tree !== 'string') return;
    tree = e.data.tree;
    waiting?.();
  });
  page.postMessage({ stage: 'ready' }, location.origin);
})();
