// Isolated-world bridge between OpenDeck SPA (MAIN world) and chrome.* APIs

const CHANNEL = 'opendeck-bridge';

function sendExtInfo() {
  const baseUrl = chrome.runtime.getURL('/');
  window.postMessage(
    {
      channel: CHANNEL,
      type: 'init',
      extensionId: chrome.runtime.id,
      baseUrl,
      version: chrome.runtime.getManifest().version,
    },
    '*'
  );
}

window.addEventListener('message', (event) => {
  if (event.source !== window) return;
  const msg = event.data;
  if (!msg || msg.channel !== CHANNEL) return;

  if (msg.type === 'ping') {
    sendExtInfo();
  } else if (msg.type === 'syncCookies') {
    chrome.runtime.sendMessage({ action: 'syncCookies' }, (resp) => {
      window.postMessage({ channel: CHANNEL, type: 'syncCookiesResult', requestId: msg.requestId, resp }, '*');
    });
  } else if (msg.type === 'getAuthCookie') {
    chrome.runtime.sendMessage({ action: 'getAuthCookie' }, (resp) => {
      window.postMessage({ channel: CHANNEL, type: 'getAuthCookieResult', requestId: msg.requestId, resp }, '*');
    });
  } else if (msg.type === 'storageGet') {
    chrome.storage.local.get(msg.keys, (result) => {
      window.postMessage({ channel: CHANNEL, type: 'storageGetResult', requestId: msg.requestId, result }, '*');
    });
  } else if (msg.type === 'storageSet') {
    chrome.storage.local.set(msg.items, () => {
      window.postMessage({ channel: CHANNEL, type: 'storageSetResult', requestId: msg.requestId }, '*');
    });
  } else if (msg.type === 'reloadExtension') {
    chrome.runtime.sendMessage({ action: 'reloadExtension' });
  }
});

sendExtInfo();
