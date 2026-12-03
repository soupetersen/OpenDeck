# Privacy Policy for OpenDeck

**Effective Date:** December 2026  
**Repository:** [https://github.com/soupetersen/OpenDeck](https://github.com/soupetersen/OpenDeck)

OpenDeck is an open-source, 100% client-side browser extension that provides a multi-column interface on `https://x.com/i/tweetdeck`.

## 1. No Data Collection or Third-Party Servers

- OpenDeck **does not collect, store, sell, or transmit** any personal information, browsing history, posts, messages, cookies, or analytics to the developer or any third-party server.
- All communication happens **directly between your browser and X (`x.com` / `twitter.com` / `twimg.com`)** using your own active X session.
- The only non-X network request OpenDeck may make is an optional read-only check to GitHub Releases (`api.github.com/repos/soupetersen/OpenDeck/releases/latest`) to notify you when a newer version is available (when installed outside a browser extension store). No personal or account identifiers are included in that request.

## 2. Local Storage Only

- Your column layout, theme, density, muted words/users, local drafts, and preferences are stored exclusively in your browser's local storage (`localStorage` and `chrome.storage.local`).
- You can export or delete your local configuration at any time from OpenDeck **Settings**.

## 3. Permissions Used

- **`cookies`**: Used strictly locally to verify and synchronize your existing `x.com` session cookies with `twitter.com` endpoints when needed for API compatibility. Cookies never leave your browser.
- **`declarativeNetRequest`**: Used exclusively on `x.com/i/tweetdeck` and `twitter.com/i/tweetdeck` to allow the local OpenDeck interface and media player to render cleanly and redirect legacy `tweetdeck.com` URLs to `x.com/i/tweetdeck`.
- **`storage`**: Used exclusively to persist your local extension state and preferences.
- **`host_permissions` (`x.com`, `twitter.com`, `twimg.com`, `tweetdeck.com`)**: Required to render OpenDeck on `x.com/i/tweetdeck`, fetch timelines/media from X, and upload media attachments.

## 4. Open Source Verification

OpenDeck's complete source code is publicly auditable at [https://github.com/soupetersen/OpenDeck](https://github.com/soupetersen/OpenDeck).

## 5. Contact

If you have questions about this privacy policy, please open an issue at [https://github.com/soupetersen/OpenDeck/issues](https://github.com/soupetersen/OpenDeck/issues).
