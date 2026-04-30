async function getCfg() {
  return await chrome.storage.sync.get({ baseUrl: "http://localhost:3000" });
}

document.getElementById("open").addEventListener("click", async () => {
  const cfg = await getCfg();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const u = tab?.url || "";
  const isListing =
    /streeteasy\.com\/(rental|sale|building)\//i.test(u) ||
    /zillow\.com\/(homedetails|b)\//i.test(u);
  const base = cfg.baseUrl.replace(/\/$/, "");
  const target = isListing
    ? `${base}/analyze?url=${encodeURIComponent(u)}`
    : base;
  chrome.tabs.create({ url: target });
  window.close();
});

document.getElementById("home").addEventListener("click", async () => {
  const cfg = await getCfg();
  chrome.tabs.create({ url: cfg.baseUrl });
  window.close();
});
