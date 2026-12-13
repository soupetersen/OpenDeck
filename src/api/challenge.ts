import type { SolverDiagnostics } from '../types/twitter';

const DEVICE_ID_KEY = 'opendeck_device_id';
const KEYWORD = 'obfiowerehiring';
const ADDITIONAL_RANDOM_NUMBER = 3;
// Transaction ID timestamps count seconds from 2023-05-01T07:00:00Z
const EPOCH_SECONDS = 1682924400;
const TOTAL_TIME = 4096;

const ON_DEMAND_FILE_HASH_REGEX =
  /(\d+):\s*["']ondemand\.s["'][\s\S]*?\}\)\[e\]\s*\|\|\s*e\)\s*\+\s*["']\.["']\s*\+\s*\(\{[\s\S]*?\b\1:\s*["']([a-zA-Z0-9_-]+)["']/;
const KEY_BYTE_INDEX_REGEX = /\(\w\[(\d{1,2})\],\s*16\)/g;
const KEY_BYTE_MOD_FALLBACK_REGEX = /\w\[(\d{1,2})\]\s*%\s*16/g;

export interface KeyByteIndices {
  rowIndex: number;
  keyBytesIndices: number[];
}

interface TransactionKeys {
  keyBytes: number[];
  animationKey: string;
}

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

export function decodeBase64(input: string): Uint8Array {
  const binary = atob(input);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function encodeBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Pure TypeScript Cubic Bézier easing solver matching Chromium's gfx::CubicBezier.
 * Zero eval / zero remote code execution — 100% Chrome Web Store MV3 compliant.
 */
export class Cubic {
  private static readonly EPSILON = 1e-7;
  private static readonly NEWTON_ITERATIONS = 4;
  private static readonly SPLINE_SAMPLES = 11;
  private static readonly SPLINE_STEP = 1.0 / (Cubic.SPLINE_SAMPLES - 1);

  private readonly ax: number;
  private readonly bx: number;
  private readonly cx: number;
  private readonly ay: number;
  private readonly by: number;
  private readonly cy: number;
  private readonly startGradient: number;
  private readonly endGradient: number;
  private readonly splineSamples: number[];

  constructor(curves: number[]) {
    const [x1, y1, x2, y2] = curves;

    this.cx = 3.0 * x1;
    this.bx = 3.0 * (x2 - x1) - this.cx;
    this.ax = 1.0 - this.cx - this.bx;
    this.cy = 3.0 * y1;
    this.by = 3.0 * (y2 - y1) - this.cy;
    this.ay = 1.0 - this.cy - this.by;

    if (x1 > 0) {
      this.startGradient = y1 / x1;
    } else if (y1 === 0 && x2 > 0) {
      this.startGradient = y2 / x2;
    } else if (y1 === 0 && y2 === 0) {
      this.startGradient = 1;
    } else {
      this.startGradient = 0;
    }

    if (x2 < 1) {
      this.endGradient = (y2 - 1) / (x2 - 1);
    } else if (y2 === 1 && x1 < 1) {
      this.endGradient = (y1 - 1) / (x1 - 1);
    } else if (y2 === 1 && y1 === 1) {
      this.endGradient = 1;
    } else {
      this.endGradient = 0;
    }

    this.splineSamples = Array.from({ length: Cubic.SPLINE_SAMPLES }, (_, i) =>
      this.sampleX(i * Cubic.SPLINE_STEP)
    );
  }

  getValue(time: number): number {
    if (time < 0) return this.startGradient * time;
    if (time > 1) return 1.0 + this.endGradient * (time - 1.0);
    return this.sampleY(this.solveCurveX(time));
  }

  private sampleX(t: number): number {
    return ((this.ax * t + this.bx) * t + this.cx) * t;
  }

  private sampleY(t: number): number {
    return ((this.ay * t + this.by) * t + this.cy) * t;
  }

  private sampleDerivativeX(t: number): number {
    return (3.0 * this.ax * t + 2.0 * this.bx) * t + this.cx;
  }

  private solveCurveX(x: number): number {
    let t0 = 0.0;
    let t1 = 1.0;
    let t2 = x;

    for (let i = 1; i < Cubic.SPLINE_SAMPLES; i++) {
      if (x <= this.splineSamples[i]) {
        t1 = Cubic.SPLINE_STEP * i;
        t0 = t1 - Cubic.SPLINE_STEP;
        t2 =
          t0 +
          ((t1 - t0) * (x - this.splineSamples[i - 1])) /
            (this.splineSamples[i] - this.splineSamples[i - 1]);
        break;
      }
    }

    let x2 = 0;
    for (let i = 0; i < Cubic.NEWTON_ITERATIONS; i++) {
      x2 = this.sampleX(t2) - x;
      if (Math.abs(x2) < Cubic.EPSILON) return t2;
      const d2 = this.sampleDerivativeX(t2);
      if (Math.abs(d2) < Cubic.EPSILON) break;
      t2 -= x2 / d2;
    }
    if (Math.abs(x2) < Cubic.EPSILON) return t2;

    while (t0 < t1) {
      x2 = this.sampleX(t2);
      if (Math.abs(x2 - x) < Cubic.EPSILON) return t2;
      if (x > x2) t0 = t2;
      else t1 = t2;
      t2 = (t1 + t0) * 0.5;
    }
    return t2;
  }
}

export function interpolateNum(fromVal: number, toVal: number, f: number): number {
  return fromVal * (1 - f) + toVal * f;
}

export function interpolate(fromList: number[], toList: number[], f: number): number[] {
  return fromList.map((from, i) => interpolateNum(from, toList[i], f));
}

export function convertRotationToMatrix(rotation: number): number[] {
  const rad = (rotation * Math.PI) / 180;
  return [Math.cos(rad), -Math.sin(rad), Math.sin(rad), Math.cos(rad)];
}

export function floatToHex(x: number): string {
  const integer = Math.floor(x);
  let fraction = x - integer;
  let result = integer > 0 ? integer.toString(16).toUpperCase() : '';
  if (fraction === 0) return result;
  result += '.';
  let guard = 0;
  while (fraction > 0 && guard++ < 64) {
    fraction *= 16;
    const digit = Math.floor(fraction);
    fraction -= digit;
    result += digit.toString(16).toUpperCase();
  }
  return result;
}

function isOdd(num: number): number {
  return num % 2 ? -1.0 : 0.0;
}

function solveScaled(value: number, minVal: number, maxVal: number, rounding: boolean): number {
  const result = (value * (maxVal - minVal)) / 255 + minVal;
  return rounding ? Math.floor(result) : Math.round(result * 100) / 100;
}

export function formatMatrixValue(value: number): string {
  if (value === 0) return '0';
  const sign = value < 0 ? '-' : '';
  const [mantissa, exponentText] = Math.abs(value).toExponential(5).split('e');
  const exponent = parseInt(exponentText, 10);
  const digits = mantissa.replace('.', '').replace(/0+$/, '') || '0';

  if (exponent < -4 || exponent >= 6) {
    const head = digits.length > 1 ? `${digits[0]}.${digits.slice(1)}` : digits;
    const expSign = exponent < 0 ? '-' : '+';
    const expDigits = String(Math.abs(exponent)).padStart(2, '0');
    return `${sign}${head}e${expSign}${expDigits}`;
  }
  if (exponent >= 0) {
    const intPart = digits.slice(0, exponent + 1).padEnd(exponent + 1, '0');
    const fracPart = digits.slice(exponent + 1);
    return fracPart ? `${sign}${intPart}.${fracPart}` : `${sign}${intPart}`;
  }
  return `${sign}0.${'0'.repeat(-exponent - 1)}${digits}`;
}

export function matrixNumbers(value: number): number[] {
  return (formatMatrixValue(value).match(/[\d.-]+/g) ?? []).map(Number);
}

export function getAnimationKey(
  keyBytes: number[],
  indices: KeyByteIndices,
  frameRows: number[][]
): string {
  const rowIndex = keyBytes[indices.rowIndex] % 16;
  const frameRow = frameRows[rowIndex];
  if (!frameRow || frameRow.length < 11) {
    throw new Error(`Missing or invalid animation frame row at index ${rowIndex}`);
  }

  const frameTime = indices.keyBytesIndices.reduce(
    (time, index) => time * (keyBytes[index] % 16),
    1
  );
  const targetTime = (Math.round(frameTime / 10) * 10) / TOTAL_TIME;

  const fromColor = frameRow.slice(0, 3);
  const toColor = frameRow.slice(3, 6);
  const toRotation = solveScaled(frameRow[6], 60, 360, true);
  const curves = frameRow.slice(7).map((value, idx) => solveScaled(value, isOdd(idx), 1, false));
  const progress = new Cubic(curves).getValue(targetTime);

  const color = interpolate(fromColor, toColor, progress).map((channel) =>
    Math.round(Math.max(0, Math.min(255, channel))).toString(16)
  );

  const rotation = interpolateNum(0, toRotation, progress);
  const matrix = convertRotationToMatrix(rotation)
    .flatMap((value) => matrixNumbers(value))
    .map((num) => {
      const hex = floatToHex(Math.abs(Number(num.toFixed(2)))).toLowerCase();
      return hex.startsWith('.') ? `0${hex}` : hex || '0';
    });

  return [...color, ...matrix, '0', '0'].join('').replace(/[.-]/g, '');
}

export function extractKeyByteIndices(chunkSource: string): KeyByteIndices {
  let indices = Array.from(chunkSource.matchAll(KEY_BYTE_INDEX_REGEX), (m) => Number(m[1]));
  if (indices.length < 2) {
    indices = Array.from(chunkSource.matchAll(KEY_BYTE_MOD_FALLBACK_REGEX), (m) => Number(m[1]));
  }
  if (indices.length < 2) {
    throw new Error('Could not extract key byte indices from X client bundle text');
  }
  const [rowIndex, ...keyBytesIndices] = indices;
  return { rowIndex, keyBytesIndices };
}

export function parseAnimationFrameRows(doc: Document, keyBytes: number[]): number[][] {
  if (keyBytes.length < 6) return [];
  const frames = doc.querySelectorAll("[id^='loading-x-anim']");
  if (frames.length === 0) return [];
  const selected = frames[keyBytes[5] % frames.length];
  const path =
    selected?.children[0]?.children[1]?.getAttribute('d') ??
    selected?.querySelectorAll('path')[1]?.getAttribute('d');
  if (!path) return [];
  return path
    .substring(9)
    .split('C')
    .map((segment) => (segment.match(/\d+/g) ?? []).map(Number));
}

export async function generateTransactionIdFromKeys(
  method: string,
  path: string,
  keyBytes: number[],
  animationKey: string,
  timeNow?: number,
  randomByteOverride?: number
): Promise<string> {
  const time = timeNow ?? Math.floor((Date.now() - EPOCH_SECONDS * 1000) / 1000);
  const data = `${method}!${path}!${time}${KEYWORD}${animationKey}`;
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data)));

  const randomByte = randomByteOverride ?? Math.floor(Math.random() * 256);
  const bytes = [
    ...keyBytes,
    ...[0, 8, 16, 24].map((shift) => (time >> shift) & 0xff),
    ...hash.slice(0, 16),
    ADDITIONAL_RANDOM_NUMBER,
  ];
  const out = Uint8Array.from([randomByte, ...bytes.map((b) => b ^ randomByte)]);
  return encodeBase64(out).replace(/=/g, '');
}

function findOnDemandScriptUrl(doc: Document, html: string): string | null {
  const sources = Array.from(doc.querySelectorAll('script'), (s) => s.textContent ?? '').filter(
    (s) => s.includes('ondemand.s')
  );
  sources.push(html);

  for (const src of sources) {
    const complexMatch = ON_DEMAND_FILE_HASH_REGEX.exec(src);
    if (complexMatch?.[2]) {
      return `https://abs.twimg.com/responsive-web/client-web/ondemand.s.${complexMatch[2]}a.js`;
    }
    const posMatch = src.match(/(\d+):\s*["']ondemand\.s["']/);
    if (posMatch) {
      const hashMatch = src.match(new RegExp(`\\b${posMatch[1]}:\\s*["']([a-zA-Z0-9_-]+)["']`));
      if (hashMatch?.[1]) {
        return `https://abs.twimg.com/responsive-web/client-web/ondemand.s.${hashMatch[1]}a.js`;
      }
    }
  }
  return null;
}

function findViteChallengeUrlInHtml(html: string): string | null {
  const m = html.match(
    /\[((?:"[\w-]+",?)+)\]\.forEach\(function\(\w+\)\{var href="(https:\/\/abs\.twimg\.com\/[^"]+\/)"\+\w+\+"\.js";[^}]*?createElement\(['"]script['"]\)/
  );
  if (!m) return null;
  const names = m[1].match(/[\w-]+/g);
  if (!names || names.length !== 1) return null;
  return `${m[2]}${names[0]}.js`;
}

async function findViteChallengeUrlFromEntry(entryUrl: string): Promise<string | null> {
  const queue = [entryUrl];
  const seen = new Set<string>();
  while (queue.length > 0 && seen.size < 25) {
    const url = queue.shift()!;
    if (seen.has(url)) continue;
    seen.add(url);
    const code = await fetch(url).then((r) => (r.ok ? r.text() : ''));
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

/**
 * Pure TypeScript Local Challenge Solver (100% Chrome Web Store MV3 compliant).
 * Reads static SVG animation frames and index metadata from X's homepage and computes
 * x-client-transaction-id locally with Web Crypto SHA-256 — zero eval, zero sandbox, zero remote execution.
 */
class LocalChallengeSolver {
  private keys: TransactionKeys | null = null;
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

  async init(): Promise<void> {
    if (this.diagnostics.state === 'ready' && this.keys) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = this._doInit().catch((err) => {
      this.initPromise = null;
      throw err;
    });
    return this.initPromise;
  }

  private async _doInit(): Promise<void> {
    const isXHost = location.hostname === 'x.com' || location.hostname === 'twitter.com';
    if (!isXHost) {
      this.updateDiagnostics({ state: 'mock', mode: 'mock' });
      return;
    }

    this.updateDiagnostics({ state: 'initializing', error: undefined });
    await this.getDeviceId();

    try {
      // Try multiple X entry pages with cache: 'no-store' so X's Service Worker
      // cannot serve a stripped offline SPA shell missing the SSR loading-x-anim SVGs.
      const candidateUrls = [
        `https://${location.hostname}/`,
        `https://${location.hostname}/explore`,
        `https://${location.hostname}/i/flow/login`,
      ];

      let homepageHtml = '';
      let doc: Document | null = null;
      let keyBytes: number[] = [];
      let frameRows: number[][] = [];
      let lastParseError = 'Failed to fetch X homepage';

      for (const candidateUrl of candidateUrls) {
        try {
          const res = await fetch(candidateUrl, { credentials: 'include', cache: 'no-store' });
          if (!res.ok) {
            lastParseError = `Failed to fetch ${candidateUrl} (HTTP ${res.status})`;
            continue;
          }
          const html = await res.text();
          const parsedDoc = new DOMParser().parseFromString(html, 'text/html');
          const verificationKey = parsedDoc
            .querySelector('meta[name="twitter-site-verification"]')
            ?.getAttribute('content');
          if (!verificationKey) {
            lastParseError = 'Could not find twitter-site-verification meta key on X homepage';
            continue;
          }
          const bytes = Array.from(decodeBase64(verificationKey));
          const rows = parseAnimationFrameRows(parsedDoc, bytes);
          if (rows.length === 0) {
            lastParseError = 'Could not parse loading-x-anim SVG frames from X homepage';
            continue;
          }
          homepageHtml = html;
          doc = parsedDoc;
          keyBytes = bytes;
          frameRows = rows;
          break;
        } catch (fetchErr) {
          lastParseError = fetchErr instanceof Error ? fetchErr.message : String(fetchErr);
        }
      }

      if (!doc || frameRows.length === 0) {
        throw new Error(lastParseError);
      }

      // Locate chunk URL purely as text data to extract key byte index offsets (never executed!)
      let chunkUrl = findOnDemandScriptUrl(doc, homepageHtml);
      if (!chunkUrl) {
        chunkUrl = findViteChallengeUrlInHtml(homepageHtml);
      }
      if (!chunkUrl) {
        const entryMatch = homepageHtml.match(
          /https:\/\/abs\.twimg\.com\/[\w/.-]+\/entry-client-[\w-]+\.js/
        );
        if (entryMatch) {
          chunkUrl = await findViteChallengeUrlFromEntry(entryMatch[0]);
        }
      }
      if (!chunkUrl) {
        throw new Error('Could not locate challenge index metadata URL in X homepage');
      }

      const chunkRes = await fetch(chunkUrl);
      if (!chunkRes.ok) {
        throw new Error(`Failed to read challenge metadata (HTTP ${chunkRes.status})`);
      }
      const chunkText = await chunkRes.text();
      const indices = extractKeyByteIndices(chunkText);
      const animationKey = getAnimationKey(keyBytes, indices, frameRows);

      this.keys = { keyBytes, animationKey };
      this.updateDiagnostics({ state: 'ready', mode: 'pure-ts', error: undefined });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.updateDiagnostics({ state: 'error', mode: 'pure-ts', error: message });
      throw err;
    }
  }

  async solve(path: string, method: string): Promise<string | null> {
    if (this.diagnostics.state === 'mock') return null;
    try {
      await this.init();
    } catch {
      return null;
    }
    if (!this.keys) return null;

    const cleanPath = path.split('?')[0];
    const txId = await generateTransactionIdFromKeys(
      method.toUpperCase(),
      cleanPath,
      this.keys.keyBytes,
      this.keys.animationKey
    );
    this.updateDiagnostics({ solvedCount: this.diagnostics.solvedCount + 1 });
    return txId;
  }

  reset() {
    this.keys = null;
    this.initPromise = null;
    this.updateDiagnostics({ state: 'idle', error: undefined });
  }
}

export const challengeSolver = new LocalChallengeSolver();
