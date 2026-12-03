import type { UpdateCheckInfo } from '../types/twitter';

const UPDATE_CACHE_KEY = 'opendeck_update_check_v1';
const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours
const REPO = 'soupetersen/OpenDeck';

export function getCurrentExtensionVersion(): string {
  const win = window as unknown as { __OPENDECK_EXTENSION__?: { version?: string } };
  return win.__OPENDECK_EXTENSION__?.version || '1.2.0';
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

export async function checkForUpdates(force = false): Promise<UpdateCheckInfo> {
  const currentVersion = getCurrentExtensionVersion();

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
      // Fallback: check package.json version on main branch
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
  window.postMessage({ channel: 'opendeck-bridge', type: 'reloadExtension' }, '*');
  return true;
}
