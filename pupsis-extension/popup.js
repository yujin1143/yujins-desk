const urlInput = document.getElementById('url');
const statusEl = document.getElementById('status');

chrome.storage.sync.get(['yujinDeskUrl', 'mingmingUrl'], (res) => {
  const saved = res.yujinDeskUrl || res.mingmingUrl;
  if (saved) urlInput.value = saved;
});

document.getElementById('save').addEventListener('click', () => {
  const yujinDeskUrl = urlInput.value.trim();
  chrome.storage.sync.set({ yujinDeskUrl, mingmingUrl: yujinDeskUrl }, () => {
    statusEl.textContent = yujinDeskUrl ? 'Saved! Open PUPSIS and click Send.' : 'Cleared (clipboard-only mode).';
  });
});
