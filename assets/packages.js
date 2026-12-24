// The Packages page: the kinds of package, one open package at a time, and tabs over
// the benchmark charts and the quick-start programs.
(() => {
  // the gold pill behind the chosen button of a row
  const pillOf = (row, chosen) => {
    const pill = row.querySelector(":scope > i");
    const place = () => {
      const on = chosen();
      if (!on) return;
      pill.style.width = on.offsetWidth + "px";
      pill.style.height = on.offsetHeight + "px";
      pill.style.transform = `translate(${on.offsetLeft}px, ${on.offsetTop}px)`;
    };
    addEventListener("resize", place);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
    place();
    requestAnimationFrame(() => row.classList.add("ready"));
    return place;
  };

  // the directory
  const cards = Array.from(document.querySelectorAll(".pk"));
  const kinds = document.querySelector(".pk-bar .pills");
  if (kinds) {
    const buttons = Array.from(kinds.querySelectorAll("button"));
    const place = pillOf(kinds, () => buttons.find((b) => b.getAttribute("aria-pressed") === "true"));
    const choose = (kind) => {
      buttons.forEach((b) => b.setAttribute("aria-pressed", b.dataset.kind === kind ? "true" : "false"));
      cards.forEach((c) => {
        c.hidden = kind !== "all" && c.dataset.kind !== kind;
        if (c.hidden) c.open = false;
      });
      place();
    };
    buttons.forEach((b) => b.addEventListener("click", () => choose(b.dataset.kind)));
    // a link to #pkg-redis shows every kind and opens that package
    const fromHash = () => {
      const card = cards.find((c) => "#" + c.id === location.hash);
      if (!card) return;
      choose("all");
      card.open = true;
      card.scrollIntoView({ block: "center" });
    };
    addEventListener("hashchange", fromHash);
    fromHash();
  }
  cards.forEach((card) => {
    card.addEventListener("toggle", () => {
      if (!card.open) return;
      cards.forEach((other) => {
        if (other !== card) other.open = false;
      });
    });
  });

  // tabs: the children named by data-tabs, one shown at a time
  document.querySelectorAll("[data-tabs]").forEach((box) => {
    const panes = Array.from(box.querySelectorAll(":scope > ." + box.dataset.tabs));
    if (panes.length < 2) return;
    const row = document.createElement("div");
    row.className = "pills";
    row.setAttribute("role", "tablist");
    const buttons = panes.map((pane, n) => {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("role", "tab");
      b.textContent = pane.querySelector(box.dataset.tabsLabel).textContent;
      b.addEventListener("click", () => show(n));
      b.addEventListener("keydown", (e) => {
        const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (!step) return;
        e.preventDefault();
        const next = (n + step + panes.length) % panes.length;
        show(next);
        buttons[next].focus();
      });
      row.append(b);
      return b;
    });
    row.append(document.createElement("i"));
    box.prepend(row);
    box.classList.add("tabbed");
    let place = () => {};
    const show = (n) => {
      panes.forEach((p, i) => (p.hidden = i !== n));
      buttons.forEach((b, i) => {
        b.setAttribute("aria-selected", i === n ? "true" : "false");
        b.tabIndex = i === n ? 0 : -1;
      });
      place();
    };
    show(0);
    place = pillOf(row, () => buttons.find((b) => b.getAttribute("aria-selected") === "true"));
    // a link to #redis-bench shows that chart
    const fromHash = () => {
      const n = panes.findIndex((p) => p.id && "#" + p.id === location.hash);
      if (n < 0) return;
      show(n);
      box.scrollIntoView({ block: "start" });
    };
    addEventListener("hashchange", fromHash);
    fromHash();
  });
})();
