// OpenDeck MV3 Service Worker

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

  if (request?.action === 'reloadExtension') {
    chrome.runtime.reload();
    return false;
  }

  return false;
});
