import type { UpdateCheckInfo } from '../types/twitter';

const UPDATE_CACHE_KEY = 'opendeck_update_check_v1';
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours
const REPO = 'soupetersen/OpenDeck';
const BRIDGE_CHANNEL = 'opendeck-bridge';

export interface StoreUpdateCheckResult {
  status: string;
  version?: string;
  readyToApply?: boolean;
}

export function getCurrentExtensionVersion(): string {
  const win = window as unknown as { __OPENDECK_EXTENSION__?: { version?: string } };
  return win.__OPENDECK_EXTENSION__?.version || '1.3.5';
}

export function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

/**
 * Triggers Chrome Web Store / Edge Add-ons native background update check via content-bridge.
 * Returns { status: 'update_available', version, readyToApply: true } when Chrome has
 * downloaded a new store version ready to install on reload.
 */
export function requestStoreUpdateCheck(): Promise<StoreUpdateCheckResult> {
  const win = window as unknown as { __OPENDECK_EXTENSION__?: unknown };
  if (!win.__OPENDECK_EXTENSION__) {
    return Promise.resolve({ status: 'unsupported', readyToApply: false });
  }

  return new Promise((resolve) => {
    const requestId = `upd_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const timeout = window.setTimeout(() => {
      window.removeEventListener('message', onMsg);
      resolve({ status: 'timeout', readyToApply: false });
    }, 4500);

    const onMsg = (ev: MessageEvent) => {
      if (ev.source !== window) return;
      const data = ev.data;
      if (
        data?.channel === BRIDGE_CHANNEL &&
        data?.type === 'requestUpdateCheckResult' &&
        data?.requestId === requestId
      ) {
        window.clearTimeout(timeout);
        window.removeEventListener('message', onMsg);
        resolve((data.resp as StoreUpdateCheckResult) || { status: 'no_update', readyToApply: false });
      }
    };

    window.addEventListener('message', onMsg);
    window.postMessage({ channel: BRIDGE_CHANNEL, type: 'requestUpdateCheck', requestId }, '*');
  });
}

/**
 * Subscribes to live store update-ready notifications pushed by background.ts
 * whenever chrome.runtime.onUpdateAvailable fires.
 */
export function subscribeToStoreUpdateReady(cb: (version: string) => void): () => void {
  const onMsg = (ev: MessageEvent) => {
    if (ev.source !== window) return;
    const data = ev.data;
    if (data?.channel === BRIDGE_CHANNEL && data?.type === 'updateReady' && typeof data.version === 'string') {
      cb(data.version);
    }
  };
  window.addEventListener('message', onMsg);
  return () => window.removeEventListener('message', onMsg);
}

export async function checkForUpdates(force = false): Promise<UpdateCheckInfo> {
  const currentVersion = getCurrentExtensionVersion();

  // 1. Check native browser store update first (Chrome Web Store / Edge Add-ons / Firefox AMO)
  const storeRes = await requestStoreUpdateCheck();
  if (storeRes.readyToApply && storeRes.version && compareSemver(storeRes.version, currentVersion) > 0) {
    const storeInfo: UpdateCheckInfo = {
      currentVersion,
      latestVersion: storeRes.version,
      hasUpdate: true,
      readyToApply: true,
      source: 'store',
      releaseUrl: `https://github.com/${REPO}/releases/latest`,
      checkedAt: Date.now(),
    };
    return storeInfo;
  }

  if (!force) {
    try {
      const cached = localStorage.getItem(UPDATE_CACHE_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as UpdateCheckInfo;
        if (Date.now() - parsed.checkedAt < CHECK_INTERVAL_MS && parsed.currentVersion === currentVersion) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
  }

  // 2. Fallback: check GitHub Releases for unpacked / sideloaded installs
  let latestVersion = currentVersion;
  let releaseUrl = `https://github.com/${REPO}/releases`;
  let releaseNotes: string | undefined;

  try {
    const relRes = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
    });
    if (relRes.ok) {
      const data = (await relRes.json()) as { tag_name?: string; html_url?: string; body?: string };
      if (data.tag_name) latestVersion = data.tag_name.replace(/^v/i, '');
      if (data.html_url) releaseUrl = data.html_url;
      if (data.body) releaseNotes = data.body.slice(0, 400);
    } else {
      const pkgRes = await fetch(`https://raw.githubusercontent.com/${REPO}/main/package.json`);
      if (pkgRes.ok) {
        const pkg = (await pkgRes.json()) as { version?: string };
        if (pkg.version) latestVersion = pkg.version;
        releaseUrl = `https://github.com/${REPO}`;
      }
    }
  } catch {
    // Offline or GitHub unavailable — fail silently
  }

  const info: UpdateCheckInfo = {
    currentVersion,
    latestVersion,
    hasUpdate: compareSemver(latestVersion, currentVersion) > 0,
    readyToApply: false,
    source: 'github',
    releaseUrl,
    releaseNotes,
    checkedAt: Date.now(),
  };

  try {
    localStorage.setItem(UPDATE_CACHE_KEY, JSON.stringify(info));
  } catch {
    // ignore
  }

  return info;
}

export function triggerExtensionReload(): boolean {
  const win = window as unknown as { __OPENDECK_EXTENSION__?: unknown };
  if (!win.__OPENDECK_EXTENSION__) return false;
  window.postMessage({ channel: BRIDGE_CHANNEL, type: 'reloadExtension' }, '*');
  return true;
}

export function applyUpdateAndReload(): boolean {
  const ok = triggerExtensionReload();
  if (!ok) return false;
  window.setTimeout(() => {
    window.location.reload();
  }, 700);
  return true;
}
