// Lumen content script — injects a floating "See real light" button into
// StreetEasy and Zillow listing pages. Click sends the current URL to Lumen.

(function () {
  if (window.__lumenInjected) return;
  window.__lumenInjected = true;

  const isListing =
    /streeteasy\.com\/(rental|sale|building)\//i.test(location.href) ||
    /zillow\.com\/(homedetails|b)\//i.test(location.href);
  if (!isListing) return;

  chrome.storage.sync.get({ baseUrl: "http://localhost:3000" }, (cfg) => {
    const button = document.createElement("button");
    button.id = "lumen-fab";
    button.setAttribute("aria-label", "Open this listing in Lumen");
    button.innerHTML = `
      <span class="lumen-fab__dot"></span>
      <span class="lumen-fab__label">See real light</span>
      <span class="lumen-fab__arrow">→</span>
    `;
    button.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const target = `${cfg.baseUrl.replace(/\/$/, "")}/analyze?url=${encodeURIComponent(location.href)}`;
      window.open(target, "_blank", "noopener");
    });
    document.documentElement.appendChild(button);

    // Reposition on scroll if any sticky elements collide — kept simple.
    setTimeout(() => button.classList.add("lumen-fab--ready"), 30);
  });
})();
