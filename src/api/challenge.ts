import type { SolverDiagnostics } from '../types/twitter';

interface ExtensionMeta {
  extensionId: string;
  baseUrl: string;
  version: string;
  solverUrl: string;
}

interface PendingSolve {
  resolve: (value: string) => void;
  reject: (err: Error) => void;
  retryTimer: ReturnType<typeof setTimeout>;
  timeoutTimer: ReturnType<typeof setTimeout>;
}

const DEVICE_ID_KEY = 'opendeck_device_id';

function generateUuidV4(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

async function readExistingDeviceId(): Promise<string | null> {
  try {
    return await new Promise<string | null>((resolve) => {
      const req = indexedDB.open('localforage');
      req.onerror = () => resolve(null);
      req.onsuccess = () => {
        try {
          const db = req.result;
          if (!db.objectStoreNames.contains('keyvaluepairs')) {
            resolve(null);
            return;
          }
          const tx = db.transaction(['keyvaluepairs'], 'readonly');
          const store = tx.objectStore('keyvaluepairs');
          const cursorReq = store.openCursor();
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (!cursor) {
              resolve(null);
              return;
            }
            if (typeof cursor.key === 'string' && cursor.key.startsWith('device:rweb.dmCryptoKeys')) {
              const val = cursor.value as { deviceId?: string } | undefined;
              resolve(val?.deviceId ?? null);
              return;
            }
            cursor.continue();
          };
          cursorReq.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      };
    });
  } catch {
    return null;
  }
}

function findChallengeModuleInHtml(html: string): string | null {
  const m = html.match(
    /\[((?:"[\w-]+",?)+)\]\.forEach\(function\(\w+\)\{var href="(https:\/\/abs\.twimg\.com\/[^"]+\/)"\+\w+\+"\.js";[^}]*?createElement\(['"]script['"]\)/
  );
  if (!m) return null;
  const names = m[1].match(/[\w-]+/g);
  if (!names || names.length !== 1) return null;
  return `${m[2]}${names[0]}.js`;
}

async function findChallengeModuleFromEntry(entryUrl: string): Promise<string | null> {
  const queue = [entryUrl];
  const seen = new Set<string>();
  while (queue.length > 0 && seen.size < 30) {
    const url = queue.shift()!;
    if (seen.has(url)) continue;
    seen.add(url);
    const code = await fetch(url).then((r) => r.text());
    if (code.includes('x-client-transaction-id')) {
      const m = code.match(/import\(["'`](\.{1,2}\/[\w/-]+\.js)["'`]\)\.then\(\(?(\w+)\)?=>\2\.default\(\)\)/);
      if (m) return new URL(m[1], url).href;
    }
    for (const imp of code.matchAll(/from\s*["'`](\.{1,2}\/[\w/-]+\.js)["'`]/g)) {
      queue.push(new URL(imp[1], url).href);
    }
  }
  return null;
}

class LocalChallengeSolver {
  private iframe: HTMLIFrameElement | null = null;
  private solveId = 1;
  private pending = new Map<number, PendingSolve>();
  private initPromise: Promise<void> | null = null;
  private deviceId: string | null = null;
  private listeners = new Set<(diag: SolverDiagnostics) => void>();
  private diagnostics: SolverDiagnostics = {
    state: 'idle',
    solvedCount: 0,
  };

  private updateDiagnostics(patch: Partial<SolverDiagnostics>) {
    this.diagnostics = { ...this.diagnostics, ...patch };
    for (const cb of this.listeners) cb(this.diagnostics);
  }

  subscribe(cb: (diag: SolverDiagnostics) => void): () => void {
    this.listeners.add(cb);
    cb(this.diagnostics);
    return () => this.listeners.delete(cb);
  }

  getDiagnostics(): SolverDiagnostics {
    return this.diagnostics;
  }

  async getDeviceId(): Promise<string> {
    if (this.deviceId) return this.deviceId;
    const stored = localStorage.getItem(DEVICE_ID_KEY);
    if (stored) {
      this.deviceId = stored;
      return stored;
    }
    const existing = await readExistingDeviceId();
    const id = existing || generateUuidV4();
    this.deviceId = id;
    localStorage.setItem(DEVICE_ID_KEY, id);
    return id;
  }

  private getExtensionMeta(): ExtensionMeta | null {
    const win = window as unknown as { __OPENDECK_EXTENSION__?: ExtensionMeta };
    return win.__OPENDECK_EXTENSION__ ?? null;
  }

  async init(): Promise<void> {
    if (this.diagnostics.state === 'ready') return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = this._doInit().catch((err) => {
      this.initPromise = null;
      throw err;
    });
    return this.initPromise;
  }

  private async _doInit(): Promise<void> {
    const meta = this.getExtensionMeta();
    const isXHost = location.hostname === 'x.com' || location.hostname === 'twitter.com';
    if (!isXHost) {
      this.updateDiagnostics({ state: 'mock', mode: 'mock' });
      return;
    }

    this.updateDiagnostics({ state: 'initializing', error: undefined });
    await this.getDeviceId();

    const solverUrl = meta?.solverUrl;
    if (!solverUrl) {
      const msg = 'Local sandboxed solver URL unavailable — ensure OpenDeck extension is properly loaded.';
      this.updateDiagnostics({ state: 'error', error: msg });
      throw new Error(msg);
    }

    if (!this.iframe) {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.width = '0px';
      iframe.style.height = '0px';
      iframe.style.border = 'none';
      iframe.style.opacity = '0';
      iframe.style.pointerEvents = 'none';
      iframe.tabIndex = -1;
      iframe.setAttribute('aria-hidden', 'true');
      iframe.src = solverUrl;
      document.body.appendChild(iframe);
      this.iframe = iframe;

      window.addEventListener('message', this.handleMessage);
    }

    const homepageHtml = await fetch(`https://${location.hostname}/`, { credentials: 'include' }).then((r) => {
      if (!r.ok) throw new Error(`Failed to fetch X homepage (HTTP ${r.status})`);
      return r.text();
    });

    const dom = new DOMParser().parseFromString(homepageHtml, 'text/html');
    const anims = Array.from(dom.querySelectorAll('svg[id^="loading-x"]')).map((svg) => svg.outerHTML);
    const verificationCode = dom.querySelector('meta[name="twitter-site-verification"]')?.getAttribute('content') || '';

    const vendorMatch = homepageHtml.match(/vendor\.(\w+)\.js"/);
    const entryMatch = homepageHtml.match(/https:\/\/abs\.twimg\.com\/[\w/.-]+\/entry-client-[\w-]+\.js/);

    let initPayload: Record<string, unknown>;
    let mode: 'webpack' | 'vite';

    if (vendorMatch) {
      mode = 'webpack';
      const vendorCode = vendorMatch[1];
      const challengePosMatch = homepageHtml.match(/(\d+):"ondemand\.s"/);
      if (!challengePosMatch) throw new Error('Could not locate ondemand.s module index in X homepage');
      const challengeCodeMatch = homepageHtml.match(new RegExp(`${challengePosMatch[1]}:"(\\w+)"`));
      if (!challengeCodeMatch) throw new Error('Could not locate ondemand.s hash in X homepage');

      const [challengeData, vendorData] = await Promise.all([
        fetch(`https://abs.twimg.com/responsive-web/client-web/ondemand.s.${challengeCodeMatch[1]}a.js`).then((r) => r.text()),
        fetch(`https://abs.twimg.com/responsive-web/client-web/vendor.${vendorCode}.js`).then((r) => r.text()),
      ]);
      initPayload = { challenge: challengeData, vendor: vendorData };
    } else if (entryMatch) {
      mode = 'vite';
      const challengeUrl = findChallengeModuleInHtml(homepageHtml) || (await findChallengeModuleFromEntry(entryMatch[0]));
      if (!challengeUrl) throw new Error('Could not locate Vite challenge module in X client');
      initPayload = { challengeUrl };
    } else {
      throw new Error('Unrecognized X web client bundle format');
    }

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        cleanup();
        const msg = 'Timed out waiting for local solver iframe initialization';
        this.updateDiagnostics({ state: 'error', mode, error: msg });
        reject(new Error(msg));
      }, 15000);

      const onMsg = (ev: MessageEvent) => {
        if (ev.source !== this.iframe?.contentWindow) return;
        if (ev.data?.action === 'ready') {
          cleanup();
          this.updateDiagnostics({ state: 'ready', mode, error: undefined });
          resolve();
        } else if (ev.data?.action === 'initError') {
          cleanup();
          const err = String(ev.data.error || 'Unknown solver init error');
          this.updateDiagnostics({ state: 'error', mode, error: err });
          reject(new Error(err));
        }
      };

      const cleanup = () => {
        clearTimeout(timeout);
        window.removeEventListener('message', onMsg);
      };

      window.addEventListener('message', onMsg);

      const sendInit = () => {
        this.iframe?.contentWindow?.postMessage(
          {
            action: 'init',
            ...initPayload,
            anims,
            verificationCode,
          },
          '*'
        );
      };

      if (this.iframe?.contentWindow) {
        sendInit();
        setTimeout(() => {
          if (this.diagnostics.state === 'initializing') sendInit();
        }, 1200);
      } else {
        this.iframe?.addEventListener('load', sendInit, { once: true });
      }
    });
  }

  private handleMessage = (ev: MessageEvent) => {
    if (ev.source !== this.iframe?.contentWindow) return;
    const data = ev.data;
    if (!data || typeof data !== 'object') return;

    if (data.action === 'solved' && typeof data.id === 'number') {
      const entry = this.pending.get(data.id);
      if (entry) {
        clearTimeout(entry.retryTimer);
        clearTimeout(entry.timeoutTimer);
        this.pending.delete(data.id);
        this.updateDiagnostics({ solvedCount: this.diagnostics.solvedCount + 1 });
        entry.resolve(String(data.result));
      }
    } else if (data.action === 'error' && typeof data.id === 'number') {
      const entry = this.pending.get(data.id);
      if (entry) {
        clearTimeout(entry.retryTimer);
        clearTimeout(entry.timeoutTimer);
        this.pending.delete(data.id);
        entry.reject(new Error(String(data.error || 'Solver error')));
      }
    }
  };

  async solve(path: string, method: string): Promise<string | null> {
    if (this.diagnostics.state === 'mock') return null;
    try {
      await this.init();
    } catch {
      return null;
    }
    if (!this.iframe?.contentWindow) return null;

    const id = this.solveId++;
    return new Promise<string>((resolve, reject) => {
      const send = () => {
        this.iframe?.contentWindow?.postMessage({ action: 'solve', id, path, method }, '*');
      };

      const retryTimer = setTimeout(() => {
        if (this.pending.has(id)) send();
      }, 4000);

      const timeoutTimer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error('Challenge solver timed out'));
        }
      }, 15000);

      this.pending.set(id, { resolve, reject, retryTimer, timeoutTimer });
      send();
    });
  }

  reset() {
    this.initPromise = null;
    this.updateDiagnostics({ state: 'idle', error: undefined });
  }
}

export const challengeSolver = new LocalChallengeSolver();
