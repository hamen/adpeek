// Isolated world: relays page requests to the service worker.
window.addEventListener('message', (e) => {
  if (e.source !== window || e.data?.src !== 'admob28-page') return;
  const { id, type } = e.data;
  chrome.runtime.sendMessage({ type }, (res) => {
    window.postMessage({ src: 'admob28-ext', id, ...(res || { error: chrome.runtime.lastError?.message }) }, '*');
  });
});
