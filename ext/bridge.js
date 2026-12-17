// Isolated world: relays page requests to the service worker.
window.addEventListener('message', (e) => {
  if (e.source !== window || e.data?.src !== 'adpeek-page') return;
  const { id, type } = e.data;
  chrome.runtime.sendMessage({ type }, (res) => {
    window.postMessage({ src: 'adpeek-ext', id, ...(res || { error: chrome.runtime.lastError?.message }) }, '*');
  });
});
