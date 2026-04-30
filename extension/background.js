// Set sensible defaults on install.
chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.sync.get(["baseUrl"]);
  if (!existing.baseUrl) {
    await chrome.storage.sync.set({ baseUrl: "http://localhost:3000" });
  }
});

// Toolbar icon click on a non-listing page: open Lumen home in a new tab.
chrome.action.onClicked?.addListener?.(async (tab) => {
  const cfg = await chrome.storage.sync.get({ baseUrl: "http://localhost:3000" });
  const u = (tab && tab.url) || "";
  const isListing =
    /streeteasy\.com\/(rental|sale|building)\//i.test(u) ||
    /zillow\.com\/(homedetails|b)\//i.test(u);
  const target = isListing
    ? `${cfg.baseUrl.replace(/\/$/, "")}/analyze?url=${encodeURIComponent(u)}`
    : cfg.baseUrl;
  chrome.tabs.create({ url: target });
});
