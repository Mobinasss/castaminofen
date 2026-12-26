import { describe, expect, it } from 'vitest';
import { getContinuousListenDelta, getResumePosition } from './player-progress';

describe('player progress helpers', () => {
  it('counts normal forward playback but ignores seeks and long gaps', () => {
    expect(getContinuousListenDelta(undefined, 5)).toBe(0);
    expect(getContinuousListenDelta(10, 15)).toBe(5);
    expect(getContinuousListenDelta(15, 120)).toBe(0);
    expect(getContinuousListenDelta(120, 110)).toBe(0);
  });

  it('does not resume completed episodes or positions at the end', () => {
    expect(getResumePosition(null, 300)).toBe(0);
    expect(getResumePosition({ positionSeconds: 100, completedAt: '2026-01-01T00:00:00Z' }, 300)).toBe(0);
    expect(getResumePosition({ positionSeconds: 290, durationSeconds: 300 }, 300)).toBe(0);
    expect(getResumePosition({ positionSeconds: 75, durationSeconds: 300 }, 300)).toBe(75);
  });
});
