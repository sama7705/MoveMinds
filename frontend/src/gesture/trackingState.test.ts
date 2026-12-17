import { describe, expect, it } from 'vitest';
import { bodyStateAfter, handStateAfter } from './trackingState';

describe('handStateAfter', () => {
  const grace = 400;
  const recal = 6000;
  it('keeps a never-seen hand as none', () => {
    expect(handStateAfter('none', 10_000, grace, recal)).toBe('none');
  });
  it('holds the previous state inside the grace period', () => {
    expect(handStateAfter('detected', 300, grace, recal)).toBe('detected');
  });
  it('reports lost after the grace period, then recalibrate', () => {
    expect(handStateAfter('detected', 401, grace, recal)).toBe('lost');
    expect(handStateAfter('lost', 6001, grace, recal)).toBe('recalibrate');
  });
});

describe('bodyStateAfter', () => {
  it('is detected whenever the body is tracked', () => {
    expect(bodyStateAfter('none', true, 0, 500)).toBe('detected');
    expect(bodyStateAfter('lost', true, 0, 500)).toBe('detected');
  });
  it('stays none until a body has been seen', () => {
    expect(bodyStateAfter('none', false, Infinity, 500)).toBe('none');
  });
  it('rides out short dropouts, then reports lost', () => {
    expect(bodyStateAfter('detected', false, 200, 500)).toBe('detected');
    expect(bodyStateAfter('detected', false, 501, 500)).toBe('lost');
  });
});
