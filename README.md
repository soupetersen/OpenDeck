# OpenDeck

[🇺🇸 English](README.md) · [🇧🇷 Português (BR)](README.pt-BR.md)

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-Install%20OpenDeck-0ea5e9?style=for-the-badge&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/opendeck/ckjdjjoihjmdcfnhmdbafklegbamlkfd)
[![GitHub Release](https://img.shields.io/github/v/release/soupetersen/OpenDeck?style=for-the-badge&color=1e293b)](https://github.com/soupetersen/OpenDeck/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=for-the-badge)](LICENSE)

**OpenDeck** is a completely modernized fork of [OldTweetDeck](https://github.com/dimdenGD/OldTweetDeck) that replaces the legacy 2022 minified bundle with a fast, modern web UI built on **React 19 + TypeScript + Vite + Tailwind CSS v4**, running 100% locally inside a Manifest V3 browser extension on `https://x.com/i/tweetdeck`.

![OpenDeck Showcase](store-assets/promo-marquee-1400x560.png)

---

## Highlights & Improvements over OldTweetDeck

### Modern, Fluid UI
- **Drag-and-drop columns** (`@dnd-kit`) by the column header to freely reorder your workspace.
- **Individual column resizing** by dragging the right edge of any column (or using quick `S / M / L / XL` presets).
- **Smooth, zero-overlap timelines** with `React.memo` rendering and connected conversation threads (including `<Name> replied` context headers and clickable **View full thread** breaks).
- **3 built-in themes**: Dark (Dim), AMOLED (Pure Black), and Light, plus configurable density and font size.
- **Classic TweetDeck in-column replies**: clicking any post opens its conversation & replies inside the same column with a `← Back` button that preserves your exact scroll position.
- **X-style micro-interactions**: hover circular halos, Like heart burst + particle ring, Repost bounce, Bookmark pop, and smooth slide-in for new live posts.
- **Adaptive Live (Auto) mode**: dynamically reads X's `x-rate-limit-*` headers to poll as fast as safely possible without hitting HTTP 429 (enabled by default on **Following**, optional on any column alongside fast fixed intervals down to `5s`).
- **Zero CSS / RTL bleed**: isolates extension styles from X's native stylesheet and enforces `dir="ltr"` (fixes OldTweetDeck #581, #582, #554).

### Modern X Features (2025–2026)
- **X Articles**: renders article cards with a built-in full reader modal directly inside OpenDeck.
- **Interactive Polls**: vote directly in any column or thread reply with instant optimistic percentage bars and live vote count reconciliation.
- **X Communities**: dedicated Community column (paste any Community URL or ID) + clickable community badge on posts.
- **Views & Bookmarks counts**, **Edited** badge, and **"View quotes"** (`quoted_tweet_id:`) action in the post menu.
- **Collapsible long Note Tweets**: automatically collapses long posts with a *"Show more / Show less"* toggle (#497).
- **Viewport auto-translation**: automatically translates foreign-language posts as they scroll into view with in-memory caching (#542).

### Power-User Columns & Controls
- **Column types**: **Following**, **For You**, **Algorithmic Topics**, **Communities**, **Notifications**, **Mentions**, **Search** (`Latest / Top / Media / People`), **Lists** (with inline List Members viewer/editor #548, #533), **User Profiles**, **Bookmarks**, and **Explore / Trends**.
- **Per-column filters**: hide reposts, hide replies, media-only, verified-only, minimum likes, and column muted words.
- **True global mutes**: muted words and `@users` (plus native X muted/blocked accounts) are filtered across main posts, reposts, replies, **and Quote Tweets** (#131, #197, #387, #427).
- **Per-column alerts**: synthesized Web Audio sound presets (`Chime`, `Pop`, `Ping`) + desktop notifications (#221, #381, #338).
- **Configurable copy-link domain**: `x.com`, `fixupx.com`, `fxtwitter.com`, or `vxtwitter.com` (#212).
- **Native HTML5 + HLS.js video player** (fixes #563) and zoomable image lightbox.
- **Full-featured Composer**: chained threads, **Ctrl+V** clipboard image paste, upload progress bar (#534), ALT text, replies, quote posts, quick emojis, and local drafts.
- **Keyboard shortcuts**: `N` (new post), `A` (add column), `R` (refresh all), `,` (settings), `?` (shortcuts), `Esc` (close).

### Zero External Dependencies & Reliability
- Removes all external runtime servers (`oldtd.org`, `tweetdeck.dimden.dev`, and runtime GitHub JS downloads).
- **Pure TypeScript MV3 transaction solver** (`src/api/challenge.ts`): computes `x-client-transaction-id` locally with Web Crypto SHA-256 — **zero `eval()`, zero `sandbox`, zero remotely hosted code** (100% Chrome Web Store & Firefox AMO compliant).
- **Dynamic GraphQL Query ID auto-discovery** from X's live bundle with automatic 404 self-healing.
- **Rate Limit Saver Mode** (#517, #495, #487): auto-pauses polling after 3 minutes of inactivity, 4x slower polling in background tabs, live `req/min` telemetry, and exponential backoff on HTTP 429.
- **Actionable connection diagnostics**: replaces `TD.core.defer.XMLHttpRequestError()` with clear error details and one-click cookie sync.
- **Easy migration**: imports legacy `OTDState.json` exports from OldTweetDeck directly.
- **Privacy**: 100% local, zero tracking — see [PRIVACY.md](PRIVACY.md).

---

## Installation

### Option A — Chrome Web Store (Recommended · Automatic Updates)
Works on **Google Chrome, Microsoft Edge, Brave, Arc, Opera, and Vivaldi**:

1. Install directly from the [**Chrome Web Store**](https://chromewebstore.google.com/detail/opendeck/ckjdjjoihjmdcfnhmdbafklegbamlkfd).
2. Make sure you are signed in on `https://x.com`.
3. Open [**https://x.com/i/tweetdeck**](https://x.com/i/tweetdeck) (or click the OpenDeck extension icon in your toolbar).

### Option B — Manual Release ZIP (Firefox or Unpacked Chromium)
1. Go to [**Releases**](https://github.com/soupetersen/OpenDeck/releases/latest) and download:
   - `OpenDeck-Chrome.zip` for **Chrome, Edge, Brave, Opera, Vivaldi, Arc**
   - `OpenDeck-Firefox.zip` for **Firefox 128+**
2. Extract the ZIP archive into a permanent folder.
3. **Chrome / Edge / Brave**: open `chrome://extensions`, enable **Developer mode**, click **Load unpacked**, and select the extracted folder.
4. Open [**https://x.com/i/tweetdeck**](https://x.com/i/tweetdeck).

### Option C — Build from Source
Requires **Node.js 20+**.

```bash
git clone https://github.com/soupetersen/OpenDeck.git
cd OpenDeck
npm install
npm run build
```

This generates:
- `dist/` — Chromium Manifest V3 extension
- `dist-firefox/` — Firefox Manifest V3 extension

Load `dist/` via **Load unpacked** in `chrome://extensions`.

### Local UI Preview Mode (Mock Data)
```bash
npm run dev
```
Open `http://localhost:5173` to test the UI outside `x.com` with rich mock posts (polls, articles, videos, threads, and communities).

### Tests & Release Packaging
```bash
npm run typecheck
npm test
npm run pack
```

---

## How Updates Work

1. **X API rotations (automatic in real time)**:
   - When X rotates GraphQL Query IDs or updates `x-client-transaction-id`, OpenDeck extracts updated hashes and challenge data directly from the live `x.com` bundle automatically — no reinstall needed.
2. **Chrome Web Store installs (automatic)**:
   - When a new version is published to the Chrome Web Store, Chrome downloads it in the background and OpenDeck displays an in-app update prompt (`Update & reload`) to apply it and refresh the page in one click. You can also trigger an immediate check in **Settings → Extension Updates → Check now**.
3. **Unpacked / manual installs**:
   - OpenDeck checks GitHub Releases every 6 hours and shows an update badge when a newer version is available. Replace the folder (or run `git pull && npm run build`) and click **Reload extension**.

---

## Credits & License

Forked from and inspired by [dimdenGD/OldTweetDeck](https://github.com/dimdenGD/OldTweetDeck).  
Licensed under the **MIT License**.
