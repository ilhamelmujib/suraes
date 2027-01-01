// The API pages: the wide search button of the first page opens the site's search, and
// the list at the side shows the page one is on.
(() => {
  const open = document.getElementById("api-search");
  const button = document.getElementById("search-open");
  if (open && button) {
    if (!/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)) open.querySelector("kbd").textContent = "Ctrl K";
    open.addEventListener("click", () => button.click());
  }
  const side = document.querySelector("nav.sidebar");
  const here = side && side.querySelector("a.current");
  if (here) side.scrollTop = here.offsetTop - side.clientHeight / 2;
})();
