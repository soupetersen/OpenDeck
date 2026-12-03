// Isolated-world bridge between OpenDeck SPA (MAIN world) and chrome.* APIs

const CHANNEL = 'opendeck-bridge';

function isContextValid(): boolean {
  try {
    return Boolean(chrome.runtime?.id);
  } catch {
    return false;
  }
}

function sendExtInfo() {
  if (!isContextValid()) return;
  try {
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
    chrome.runtime.sendMessage({ action: 'getPendingUpdate' }, (resp) => {
      void chrome.runtime.lastError;
      if (resp?.version) {
        window.postMessage({ channel: CHANNEL, type: 'updateReady', version: resp.version }, '*');
      }
    });
  } catch {
    // Extension context was invalidated (e.g. after a reload)
  }
}

// Forward background store-update notifications directly to the OpenDeck SPA
try {
  chrome.runtime.onMessage.addListener((message) => {
    if (message?.action === 'updateReady' && typeof message.version === 'string') {
      window.postMessage({ channel: CHANNEL, type: 'updateReady', version: message.version }, '*');
    }
  });
} catch {
  // Ignore if context is invalid
}

window.addEventListener('message', (event) => {
  if (event.source !== window) return;
  const msg = event.data;
  if (!msg || msg.channel !== CHANNEL) return;

  try {
    if (msg.type === 'ping') {
      sendExtInfo();
    } else if (msg.type === 'syncCookies') {
      if (!isContextValid()) {
        window.postMessage({ channel: CHANNEL, type: 'syncCookiesResult', requestId: msg.requestId, resp: { ok: false } }, '*');
        return;
      }
      chrome.runtime.sendMessage({ action: 'syncCookies' }, (resp) => {
        void chrome.runtime.lastError;
        window.postMessage({ channel: CHANNEL, type: 'syncCookiesResult', requestId: msg.requestId, resp }, '*');
      });
    } else if (msg.type === 'getAuthCookie') {
      if (!isContextValid()) {
        window.postMessage({ channel: CHANNEL, type: 'getAuthCookieResult', requestId: msg.requestId, resp: { hasAuth: false } }, '*');
        return;
      }
      chrome.runtime.sendMessage({ action: 'getAuthCookie' }, (resp) => {
        void chrome.runtime.lastError;
        window.postMessage({ channel: CHANNEL, type: 'getAuthCookieResult', requestId: msg.requestId, resp }, '*');
      });
    } else if (msg.type === 'storageGet') {
      if (!isContextValid()) {
        window.postMessage({ channel: CHANNEL, type: 'storageGetResult', requestId: msg.requestId, result: {} }, '*');
        return;
      }
      chrome.storage.local.get(msg.keys, (result) => {
        void chrome.runtime.lastError;
        window.postMessage({ channel: CHANNEL, type: 'storageGetResult', requestId: msg.requestId, result }, '*');
      });
    } else if (msg.type === 'storageSet') {
      if (!isContextValid()) {
        window.postMessage({ channel: CHANNEL, type: 'storageSetResult', requestId: msg.requestId }, '*');
        return;
      }
      chrome.storage.local.set(msg.items, () => {
        void chrome.runtime.lastError;
        window.postMessage({ channel: CHANNEL, type: 'storageSetResult', requestId: msg.requestId }, '*');
      });
    } else if (msg.type === 'requestUpdateCheck') {
      if (!isContextValid()) {
        window.postMessage(
          { channel: CHANNEL, type: 'requestUpdateCheckResult', requestId: msg.requestId, resp: { status: 'no_update', readyToApply: false } },
          '*'
        );
        return;
      }
      chrome.runtime.sendMessage({ action: 'requestUpdateCheck' }, (resp) => {
        void chrome.runtime.lastError;
        window.postMessage(
          {
            channel: CHANNEL,
            type: 'requestUpdateCheckResult',
            requestId: msg.requestId,
            resp: resp || { status: 'no_update', readyToApply: false },
          },
          '*'
        );
      });
    } else if (msg.type === 'reloadExtension') {
      if (isContextValid()) {
        chrome.runtime.sendMessage({ action: 'reloadExtension' }, () => {
          void chrome.runtime.lastError;
        });
      }
    }
  } catch {
    // Gracefully swallow "Extension context invalidated" after extension reload
  }
});

sendExtInfo();
