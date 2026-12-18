import { describe, expect, it } from 'vitest';
import { cameraHelpersLabel } from './cameraHelpers';

describe('cameraHelpersLabel (header indicator for face-reading helpers)', () => {
  it('shows nothing while both helpers are off', () => {
    expect(cameraHelpersLabel(false, 'off')).toBeNull();
  });
  it('names every helper that is on, and asks for calibration when needed', () => {
    expect(cameraHelpersLabel(true, 'off')).toBe('🙂 Mood helper on');
    expect(cameraHelpersLabel(false, 'uncalibrated')).toBe('👀 Eye helper on: calibrate in Comfort');
    expect(cameraHelpersLabel(true, 'on')).toBe('🙂 Mood helper on · 👀 Eye helper on');
  });
});
