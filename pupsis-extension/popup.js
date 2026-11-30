const urlInput = document.getElementById('url');
const statusEl = document.getElementById('status');

chrome.storage.sync.get(['mingmingUrl'], (res) => {
  if (res.mingmingUrl) urlInput.value = res.mingmingUrl;
});

document.getElementById('save').addEventListener('click', () => {
  const mingmingUrl = urlInput.value.trim();
  chrome.storage.sync.set({ mingmingUrl }, () => {
    statusEl.textContent = mingmingUrl ? 'Saved! Open PUPSIS and click Send.' : 'Cleared (clipboard-only mode).';
  });
});
