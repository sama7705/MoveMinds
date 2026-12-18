import { describe, expect, it } from 'vitest';
import { retryHint } from './retryHint';

describe('retryHint', () => {
  it('helps after a movement the recognizer could not read', () => {
    expect(retryHint({ result: 'rejected', reason: 'low_score' })).toMatch(/bigger, smoother/);
    expect(retryHint({ result: 'rejected', reason: 'direction_unclear' })).toMatch(/one clear move/);
  });
  it('stays silent for deliberate suppressions and recognised moves', () => {
    expect(retryHint({ result: 'rejected', reason: 'arm_raised_from_rest' })).toBeNull();
    expect(retryHint({ result: 'suppressed', reason: 'return_stroke' })).toBeNull();
    expect(retryHint({ result: 'ignored', reason: 'too_small' })).toBeNull();
    expect(retryHint({ result: 'recognized', reason: null })).toBeNull();
    expect(retryHint(undefined)).toBeNull();
  });
});
