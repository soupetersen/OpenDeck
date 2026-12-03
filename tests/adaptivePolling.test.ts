import { describe, expect, it } from 'vitest';
import { computeAdaptiveIntervalSec } from '../src/api/xClient';

describe('computeAdaptiveIntervalSec (Live Auto mode)', () => {
  const now = 1_700_000_000_000;

  it('uses safe fast baselines before first rate-limit header arrives', () => {
    expect(computeAdaptiveIntervalSec('home-following', 1, undefined, now)).toBe(20);
    expect(computeAdaptiveIntervalSec('list', 1, undefined, now)).toBe(8);
    expect(computeAdaptiveIntervalSec('notifications', 1, undefined, now)).toBe(12);
    expect(computeAdaptiveIntervalSec('explore', 1, undefined, now)).toBe(60);
  });

  it('scales interval up when multiple columns share the same bucket', () => {
    expect(computeAdaptiveIntervalSec('search', 3, undefined, now)).toBe(60);
    expect(computeAdaptiveIntervalSec('list', 2, undefined, now)).toBe(16);
  });

  it('adapts dynamically from X x-rate-limit headers with safety reserve', () => {
    // 50 limit, 44 remaining, 600s left -> reserve=6, usable=38 -> ceil(600/38)=16s
    const sec = computeAdaptiveIntervalSec(
      'home-following',
      1,
      { limit: 50, remaining: 44, resetAtMs: now + 600_000, updatedAt: now },
      now
    );
    expect(sec).toBe(16);

    // Lists with 500 limit, 450 remaining, 600s left -> clamped to fast 5s floor
    const listSec = computeAdaptiveIntervalSec(
      'list',
      1,
      { limit: 500, remaining: 450, resetAtMs: now + 600_000, updatedAt: now },
      now
    );
    expect(listSec).toBe(5);
  });

  it('backs off gracefully before exhausting remaining quota', () => {
    // 50 limit, only 5 remaining (below 12% reserve of 6), 120s left -> wait 120s
    const sec = computeAdaptiveIntervalSec(
      'home-following',
      1,
      { limit: 50, remaining: 5, resetAtMs: now + 120_000, updatedAt: now },
      now
    );
    expect(sec).toBe(120);
  });
});
