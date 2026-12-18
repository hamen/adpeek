// Isolated world: relays page requests to the background (Chrome service worker / Firefox event page).
window.addEventListener('message', (e) => {
  if (e.source !== window || e.data?.src !== 'adpeek-page') return;
  const { id, type } = e.data;
  chrome.runtime.sendMessage({ type }, (res) => {
    window.postMessage({ src: 'adpeek-ext', id, ...(res || { error: chrome.runtime.lastError?.message }) }, '*');
  });
});
