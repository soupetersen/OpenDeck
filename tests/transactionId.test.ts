import { describe, expect, it } from 'vitest';
import {
  Cubic,
  extractKeyByteIndices,
  floatToHex,
  formatMatrixValue,
  generateTransactionIdFromKeys,
  getAnimationKey,
  parseAnimationFrameRows,
} from '../src/api/challenge';

describe('Pure TypeScript x-client-transaction-id solver', () => {
  it('evaluates Cubic Bezier curves accurately at endpoints and midpoint', () => {
    const linear = new Cubic([0, 0, 1, 1]);
    expect(linear.getValue(0)).toBeCloseTo(0, 6);
    expect(linear.getValue(0.5)).toBeCloseTo(0.5, 6);
    expect(linear.getValue(1)).toBeCloseTo(1, 6);

    const ease = new Cubic([0.25, 0.1, 0.25, 1]);
    const mid = ease.getValue(0.5);
    expect(mid).toBeGreaterThan(0.75);
    expect(mid).toBeLessThan(0.85);
  });

  it('converts floats to hex strings matching Chromium representation', () => {
    expect(floatToHex(0)).toBe('');
    expect(floatToHex(0.5)).toBe('.8');
    expect(floatToHex(1.25)).toBe('1.4');
    expect(formatMatrixValue(0)).toBe('0');
    expect(formatMatrixValue(0.5)).toBe('0.5');
  });

  it('extracts key byte indices from ondemand.s chunk text without executing code', () => {
    const sampleChunk =
      'const a = (e[5], 16); const b = (t[12], 16); const c = (n[23], 16); const d = (r[31], 16);';
    const indices = extractKeyByteIndices(sampleChunk);
    expect(indices.rowIndex).toBe(5);
    expect(indices.keyBytesIndices).toEqual([12, 23, 31]);
  });

  it('parses SVG loading-x-anim paths and produces deterministic transaction IDs', async () => {
    const svgHtml = `
      <html><body>
        <svg id="loading-x-anim-0"><g><path d="M0 0"/><path d="M 1 2 3 C10 20 30 40 50 60 70 80 90 100 110 C15 25 35 45 55 65 75 85 95 105 115"/></g></svg>
        <svg id="loading-x-anim-1"><g><path d="M0 0"/><path d="M 1 2 3 C12 22 32 42 52 62 72 82 92 102 112 C18 28 38 48 58 68 78 88 98 108 118"/></g></svg>
        <svg id="loading-x-anim-2"><g><path d="M0 0"/><path d="M 1 2 3 C14 24 34 44 54 64 74 84 94 104 114 C16 26 36 46 56 66 76 86 96 106 116"/></g></svg>
        <svg id="loading-x-anim-3"><g><path d="M0 0"/><path d="M 1 2 3 C11 21 31 41 51 61 71 81 91 101 111 C19 29 39 49 59 69 79 89 99 109 119"/></g></svg>
      </body></html>
    `;
    const doc = new DOMParser().parseFromString(svgHtml, 'text/html');
    const keyBytes = Array.from({ length: 48 }, (_, i) => (i * 7 + 3) % 256);
    keyBytes[0] = 0; // rowIndex = 0
    const rows = parseAnimationFrameRows(doc, keyBytes);
    expect(rows.length).toBe(2);
    expect(rows[0].length).toBe(11);

    const animKey = getAnimationKey(keyBytes, { rowIndex: 0, keyBytesIndices: [1, 2, 3] }, rows);
    expect(animKey.length).toBeGreaterThan(6);
    expect(/^[0-9a-f]+$/i.test(animKey)).toBe(true);

    const tx1 = await generateTransactionIdFromKeys(
      'GET',
      '/i/api/graphql/abc/HomeLatestTimeline',
      keyBytes,
      animKey,
      12345678,
      42
    );
    const tx2 = await generateTransactionIdFromKeys(
      'GET',
      '/i/api/graphql/abc/HomeLatestTimeline',
      keyBytes,
      animKey,
      12345678,
      42
    );
    expect(tx1).toBe(tx2);
    expect(tx1).not.toContain('=');
    expect(tx1.length).toBeGreaterThan(60);
  });
});
