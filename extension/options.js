const input = document.getElementById("baseUrl");
const ok = document.getElementById("ok");

chrome.storage.sync.get({ baseUrl: "http://localhost:3000" }, (cfg) => {
  input.value = cfg.baseUrl;
});

document.getElementById("save").addEventListener("click", async () => {
  const value = (input.value || "").trim() || "http://localhost:3000";
  await chrome.storage.sync.set({ baseUrl: value });
  ok.textContent = "Saved.";
  setTimeout(() => (ok.textContent = ""), 1600);
});
