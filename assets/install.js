// The Install page: the tabs over the install command, and its copy button.
(() => {
  const get = document.querySelector(".get");
  if (!get) return;
  const tabs = Array.from(get.querySelectorAll("[role=tab]"));
  const pill = get.querySelector(".get-tabs > i");

  const place = () => {
    const on = tabs.find((t) => t.getAttribute("aria-selected") === "true");
    pill.style.width = on.offsetWidth + "px";
    pill.style.height = on.offsetHeight + "px";
    pill.style.transform = `translate(${on.offsetLeft}px, ${on.offsetTop}px)`;
  };

  const show = (tab, focus) => {
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
    });
    place();
    if (focus) tab.focus();
  };

  tabs.forEach((tab, n) => {
    tab.addEventListener("click", () => show(tab, false));
    tab.addEventListener("keydown", (e) => {
      const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      show(tabs[(n + step + tabs.length) % tabs.length], true);
    });
  });

  // a link to #nix, #docker, … opens that way to install
  const fromHash = () => {
    const tab = tabs.find((t) => "#" + t.id === location.hash);
    if (tab) show(tab, false);
  };
  addEventListener("hashchange", fromHash);
  addEventListener("resize", place);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
  fromHash();
  place();
  requestAnimationFrame(() => get.classList.add("ready"));

  document.querySelectorAll(".cmd .copy").forEach((button) => {
    button.addEventListener("click", async () => {
      const text = button.parentElement.querySelector("code").textContent;
      try {
        await navigator.clipboard.writeText(text);
        button.textContent = "Copied";
      } catch {
        button.textContent = "Select it";
      }
      button.classList.add("done");
      setTimeout(() => {
        button.textContent = "Copy";
        button.classList.remove("done");
      }, 1600);
    });
  });

  // the first session is typed out when it comes into view
  const term = document.querySelector(".term");
  if (term && "IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    term.classList.add("wait");
    term.querySelectorAll("pre > span").forEach((line, n) => line.style.setProperty("--n", n));
    new IntersectionObserver((seen, watch) => {
      if (!seen[0].isIntersecting) return;
      term.classList.remove("wait");
      term.classList.add("typed");
      watch.disconnect();
    }, { threshold: 0.5 }).observe(term);
  }
})();
