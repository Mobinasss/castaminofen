import { describe, expect, it } from 'vitest';
import { formatClock, resolveNextIndex, resolvePrevIndex, shuffleKeepingCurrent } from './player-queue';

describe('player queue helpers', () => {
  it('advances, wraps on repeat-all, and stays on repeat-one after ended', () => {
    expect(resolveNextIndex(0, 3, 'off', false)).toBe(1);
    expect(resolveNextIndex(2, 3, 'off', true)).toBeNull();
    expect(resolveNextIndex(2, 3, 'all', true)).toBe(0);
    expect(resolveNextIndex(1, 3, 'one', true)).toBe(1);
  });

  it('wraps previous to the last item', () => {
    expect(resolvePrevIndex(0, 4)).toBe(3);
    expect(resolvePrevIndex(2, 4)).toBe(1);
  });

  it('keeps the current track first when shuffling', () => {
    const shuffled = shuffleKeepingCurrent(
      [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }],
      'c'
    );
    expect(shuffled[0]?.id).toBe('c');
    expect(shuffled.map((item) => item.id).sort()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('formats playback clocks', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(75)).toBe('01:15');
    expect(formatClock(3661)).toBe('1:01:01');
  });
});
