// OpenDeck MV3 Service Worker

let pendingUpdateVersion: string | null = null;

async function notifyDeckTabsOfUpdate(version: string) {
  try {
    const tabs = await chrome.tabs.query({
      url: ['https://x.com/i/tweetdeck*', 'https://twitter.com/i/tweetdeck*'],
    });
    for (const tab of tabs) {
      if (tab.id != null) {
        chrome.tabs.sendMessage(tab.id, { action: 'updateReady', version }).catch(() => {
          // Tab might not be ready yet
        });
      }
    }
  } catch {
    // Ignore if tabs permission isn't needed/available
  }
}

// Fires automatically when Chrome Web Store / Edge / Firefox downloads a new version in the background
chrome.runtime.onUpdateAvailable?.addListener((details) => {
  pendingUpdateVersion = details.version;
  void chrome.storage.local.set({ opendeck_pending_update: details.version });
  void notifyDeckTabsOfUpdate(details.version);
});

// Clear any stale pending update flag once a new version actually activates
chrome.runtime.onInstalled?.addListener(() => {
  pendingUpdateVersion = null;
  void chrome.storage.local.remove('opendeck_pending_update');
});

chrome.action?.onClicked.addListener(() => {
  chrome.tabs.create({ url: 'https://x.com/i/tweetdeck' });
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request?.action === 'syncCookies') {
    (async () => {
      try {
        const cookies = await chrome.cookies.getAll({ url: 'https://x.com' });
        const tabId = sender.tab?.id;
        const stores = await chrome.cookies.getAllCookieStores();
        const storeId = stores.find((s) => tabId != null && s.tabIds.includes(tabId))?.id;

        for (const cookie of cookies) {
          try {
            await chrome.cookies.set({
              url: 'https://twitter.com',
              name: cookie.name,
              value: cookie.value,
              expirationDate: cookie.expirationDate,
              domain: '.twitter.com',
              sameSite: cookie.sameSite,
              secure: cookie.secure,
              httpOnly: cookie.httpOnly,
              storeId,
            });
          } catch {
            // Skip host-only or restricted cookies cleanly
          }
        }
        sendResponse({ ok: true, count: cookies.length });
      } catch (err) {
        sendResponse({ ok: false, error: String(err) });
      }
    })();
    return true;
  }

  if (request?.action === 'getAuthCookie') {
    chrome.cookies
      .get({ name: 'auth_token', url: 'https://x.com' })
      .then((cookie) => sendResponse({ hasAuth: Boolean(cookie?.value) }))
      .catch(() => sendResponse({ hasAuth: false }));
    return true;
  }

  if (request?.action === 'getPendingUpdate') {
    if (pendingUpdateVersion) {
      sendResponse({ version: pendingUpdateVersion });
      return false;
    }
    chrome.storage.local.get('opendeck_pending_update', (res) => {
      const stored = typeof res?.opendeck_pending_update === 'string' ? res.opendeck_pending_update : null;
      const current = chrome.runtime.getManifest().version;
      const valid = stored && stored !== current ? stored : null;
      pendingUpdateVersion = valid;
      sendResponse({ version: valid });
    });
    return true;
  }

  if (request?.action === 'requestUpdateCheck') {
    if (pendingUpdateVersion) {
      sendResponse({
        status: 'update_available',
        version: pendingUpdateVersion,
        readyToApply: true,
      });
      return false;
    }

    if (typeof chrome.runtime.requestUpdateCheck !== 'function') {
      sendResponse({ status: 'unsupported', readyToApply: false });
      return false;
    }

    try {
      chrome.runtime.requestUpdateCheck((status, details) => {
        if (chrome.runtime.lastError) {
          sendResponse({ status: 'no_update', readyToApply: false });
          return;
        }
        const version = details?.version;
        if (status === 'update_available' && version) {
          pendingUpdateVersion = version;
          void chrome.storage.local.set({ opendeck_pending_update: version });
          void notifyDeckTabsOfUpdate(version);
          sendResponse({ status, version, readyToApply: true });
        } else {
          sendResponse({ status, version, readyToApply: false });
        }
      });
    } catch {
      sendResponse({ status: 'no_update', readyToApply: false });
      return false;
    }
    return true;
  }

  if (request?.action === 'reloadExtension') {
    chrome.runtime.reload();
    return false;
  }

  return false;
});
