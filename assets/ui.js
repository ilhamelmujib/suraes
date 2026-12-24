// The UI page: the window at the top straightens as it is scrolled into view, and the
// icons, by category, come from one picture of all of them.
(() => {
  const stage = document.querySelector(".stage-in");
  if (stage && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    let asked = false;
    const tilt = () => {
      asked = false;
      // 1 at the top of the page, 0 once the page has moved about half a window
      const t = Math.max(0, Math.min(1, 1 - scrollY / (innerHeight * 0.45)));
      stage.style.setProperty("--tilt", t.toFixed(3));
    };
    addEventListener("scroll", () => {
      if (!asked) {
        asked = true;
        requestAnimationFrame(tilt);
      }
    }, { passive: true });
    tilt();
  }
})();

(() => {
  const box = document.getElementById("icon-groups");
  if (!box) return;
  // names in the order they are drawn in assets/components/icons-light.png, 24 to a row
  const GROUPS = [["arrows",["arrowLeft","arrowRight","arrowUp","arrowDown","arrowUpRight","arrowUpLeft","arrowDownRight","arrowDownLeft","arrowBack","arrowForward","chevronLeft","chevronRight","chevronUp","chevronDown","chevronBack","chevronForward","chevronsLeft","chevronsRight","chevronsUp","chevronsDown","firstPage","lastPage","swapHorizontal","swapVertical","refresh","rotateLeft","undo","redo","cornerDownLeft","cornerDownRight","cornerUpRight","cornerUpLeft","expand","collapse","moveAll","trendingUp","trendingDown"]],["actions",["plus","minus","close","check","checkDouble","edit","editSquare","trash","copy","paste","cut","save","download","upload","share","shareNodes","link","unlink","search","zoomIn","zoomOut","filter","filterFunnel","sortAscending","sortDescending","sortArrows","sliders","settings","send","reply","replyAll","forward","print","pin","eye","eyeOff","archive","inbox"]],["status",["heart","bell","lock","infoCircle","helpCircle","warning","alertCircle","alertOctagon","checkCircle","closeCircle","plusCircle","minusCircle","checkSquare","shield","shieldCheck","unlock","key","bellOff","flag","bookmark","star","thumbUp","thumbDown","sparkle","bolt","lightbulb","gift","trophy","target","award","smile","frown","meh"]],["communication",["mail","mailOpen","chat","chatDots","chats","phone","phoneIncoming","at","paperclip","megaphone","bellRing","rss","inboxIn"]],["media",["play","pause","stop","record","skipForward","skipBack","fastForward","rewind","playCircle","pauseCircle","shuffle","repeat","volume","volumeLow","volumeOff","music","mic","micOff","headphones","camera","image","video","clapperboard","radio"]],["files",["file","fileText","fileCode","fileImage","filePlus","fileMinus","fileCheck","fileSearch","fileDownload","fileUpload","fileLock","folder","folderOpen","folderPlus","clipboard","clipboardCheck","notebook","book","bookOpen","newspaper","library","bookmarks","clipboardList"]],["people",["user","userPlus","userMinus","userCheck","users","userCircle","idCard","accessibility"]],["commerce",["cart","bag","store","creditCard","wallet","tag","receipt","percent","coin","bank","package","truck","barcode","qrCode","calculator","basket","crown"]],["devices",["smartphone","tablet","laptop","monitor","tv","watch","keyboard","mouse","wifi","bluetooth","battery","batteryCharging","signal","power","plug","cpu","server","database","cloud","cloudUpload","cloudDownload"]],["time",["clock","alarm","timer","hourglass","calendar","calendarCheck","calendarPlus","calendarDays","history","sunrise"]],["places",["home","mapPin","compass","map","navigation","globe","building","car","plane","bus","bike","anchor","route"]],["weather",["sun","moon","cloudSun","rain","snow","wind","thermometer","droplet","umbrella","flame","leaf","mountain","tree","snowflake","sparkles"]],["text",["bold","italic","underline","strikethrough","alignLeft","alignCenter","alignRight","alignJustify","listBullets","listNumbers","heading","textType","quote","indent","outdent","pilcrow","textColor","languages"]],["layout",["grid","rows","columns","sidebar","sidebarRight","panelBottom","dashboard","table","window","menu","menuShort","moreHorizontal","moreVertical","grip","layers","square","circle","circleDot","toggleOn","toggleOff"]],["data",["barChart","lineChart","pieChart","areaChart","donut","activity","gauge","hash","sigma","scatter"]],["dev",["code","terminal","bug","gitBranch","gitCommit","gitMerge","gitPullRequest","braces","command","rocket","sync"]],["account",["login","logout","externalLink","fingerprint","scanQr","headset","briefcase","banknote"]],["objects",["palette","coffee","utensils","dumbbell","gamepad","pill","graduationCap","lifebuoy","ticket","hexagon","triangle","diamond","plusSquare","minusSquare","closeSquare","arrowCircleRight","arrowCircleLeft","arrowCircleUp","arrowCircleDown","userX","bellPlus","bookmarkCheck","shieldAlert","contrast","wifiOff","locate","verified"]]];
  const COLS = 24;
  let k = 0;
  const cells = [];
  for (const [group, names] of GROUPS) {
    const part = document.createElement("div");
    part.className = "icon-group";
    const head = document.createElement("h3");
    head.innerHTML = `${group} <span>${names.length}</span>`;
    const grid = document.createElement("div");
    grid.className = "icon-grid";
    for (const name of names) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "icon";
      b.title = name;
      b.setAttribute("aria-label", "Copy the name " + name);
      const i = document.createElement("i");
      i.style.setProperty("--x", k % COLS);
      i.style.setProperty("--y", Math.floor(k / COLS));
      const label = document.createElement("span");
      label.textContent = name;
      b.append(i, label);
      b.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(name);
          label.textContent = "copied";
        } catch {
          label.textContent = "select it";
        }
        b.classList.add("done");
        setTimeout(() => {
          label.textContent = name;
          b.classList.remove("done");
        }, 1200);
      });
      grid.append(b);
      cells.push({ name: name.toLowerCase(), group, b, part });
      k++;
    }
    part.append(head, grid);
    box.append(part);
  }
  const q = document.getElementById("icon-q");
  const count = document.getElementById("icon-n");
  // the rest of the set opens with a button, or by searching
  const all = document.getElementById("icon-all");
  const open = (on) => {
    box.classList.toggle("open", on);
    all.setAttribute("aria-expanded", on ? "true" : "false");
    all.textContent = on ? "Show fewer" : `Show all ${cells.length} icons`;
  };
  all.addEventListener("click", () => {
    const on = !box.classList.contains("open");
    open(on);
    if (!on) document.getElementById("icons").scrollIntoView({ block: "start" });
  });
  const find = () => {
    const words = q.value.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    const live = new Set();
    for (const c of cells) {
      const hit = words.every((w) => c.name.includes(w) || c.group.includes(w));
      c.b.hidden = !hit;
      if (hit) {
        shown++;
        live.add(c.part);
      }
    }
    box.querySelectorAll(".icon-group").forEach((p) => (p.hidden = !live.has(p)));
    count.textContent = words.length ? `${shown} of ${cells.length}` : "";
    if (words.length) open(true);
  };
  q.addEventListener("input", find);
})();

// Tabs: the children named by data-tabs, one shown at a time, under a row of pills.
(() => {
  document.querySelectorAll("[data-tabs]").forEach((box) => {
    const panes = Array.from(box.querySelectorAll(":scope > ." + box.dataset.tabs));
    if (panes.length < 2) return;
    const row = document.createElement("div");
    row.className = "pills";
    row.setAttribute("role", "tablist");
    const pill = document.createElement("i");
    const place = () => {
      const on = buttons.find((b) => b.getAttribute("aria-selected") === "true");
      pill.style.width = on.offsetWidth + "px";
      pill.style.height = on.offsetHeight + "px";
      pill.style.transform = `translate(${on.offsetLeft}px, ${on.offsetTop}px)`;
    };
    const show = (n) => {
      panes.forEach((p, i) => (p.hidden = i !== n));
      buttons.forEach((b, i) => {
        b.setAttribute("aria-selected", i === n ? "true" : "false");
        b.tabIndex = i === n ? 0 : -1;
      });
      place();
    };
    const buttons = panes.map((pane, n) => {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("role", "tab");
      b.textContent = pane.dataset.title;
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
    row.append(pill);
    box.prepend(row);
    show(0);
    addEventListener("resize", place);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
    requestAnimationFrame(() => row.classList.add("ready"));
  });
})();

// One model: the chosen tone, style and size show their button and write its line.
(() => {
  const img = document.getElementById("model-img");
  if (!img) return;
  const chosen = { tone: "danger", style: "soft", size: "sm" };
  document.querySelectorAll(".pick").forEach((pick) => {
    const key = pick.dataset.key;
    const buttons = Array.from(pick.querySelectorAll("button"));
    buttons.forEach((b) => {
      b.addEventListener("click", () => {
        chosen[key] = b.textContent;
        buttons.forEach((o) => o.setAttribute("aria-pressed", o === b ? "true" : "false"));
        const word = document.querySelector(`.model-code .v[data-key="${key}"]`);
        word.textContent = "." + b.textContent;
        word.classList.add("flash");
        setTimeout(() => word.classList.remove("flash"), 500);
        const next = new Image();
        next.onload = () => {
          img.src = next.src;
          img.classList.remove("swap");
        };
        img.classList.add("swap");
        next.src = `assets/components/model/${chosen.tone}-${chosen.style}-${chosen.size}.png`;
        img.alt = `A Delete button in the ${chosen.tone} tone, the ${chosen.style} style and the ${chosen.size} size`;
      });
    });
  });
})();
