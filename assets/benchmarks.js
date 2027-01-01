// The Benchmarks page: the board shows one program at a time, by time or by memory.
// Without this script every program is shown, one under the other.
(() => {
  const board = document.getElementById("board");
  if (!board) return;
  const tabs = Array.from(board.querySelectorAll("[role=tab]"));
  const panes = tabs.map((t) => document.getElementById(t.getAttribute("aria-controls")));
  const measures = Array.from(board.querySelectorAll(".measure button"));

  const show = (n, move) => {
    tabs.forEach((t, i) => {
      t.setAttribute("aria-selected", i === n ? "true" : "false");
      t.tabIndex = i === n ? 0 : -1;
      panes[i].hidden = i !== n;
      panes[i].classList.remove("run");
    });
    void panes[n].offsetWidth;
    panes[n].classList.add("run");
    if (move) {
      const list = tabs[n].parentElement;
      if (list.scrollWidth > list.clientWidth) list.scrollTo({ left: tabs[n].offsetLeft - list.clientWidth / 2 + tabs[n].offsetWidth / 2, behavior: "smooth" });
    }
  };

  tabs.forEach((t, n) => {
    t.addEventListener("click", () => show(n, true));
    t.addEventListener("keydown", (e) => {
      const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const next = (n + step + tabs.length) % tabs.length;
      show(next, true);
      tabs[next].focus({ preventScroll: true });
    });
  });

  measures.forEach((m) => m.addEventListener("click", () => {
    measures.forEach((o) => o.setAttribute("aria-pressed", o === m ? "true" : "false"));
    board.querySelectorAll(".plot").forEach((p) => (p.hidden = p.dataset.measure !== m.dataset.measure));
    show(tabs.findIndex((t) => t.getAttribute("aria-selected") === "true"), false);
  }));

  // a link to #bench-sort opens that program
  const linked = () => panes.findIndex((p) => "#" + p.id === location.hash);
  addEventListener("hashchange", () => linked() >= 0 && show(linked(), true));
  show(Math.max(0, linked()), false);
})();
