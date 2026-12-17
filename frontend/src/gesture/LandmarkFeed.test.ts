import { describe, expect, it, vi } from 'vitest';
import { LandmarkFeed, type TrackingFrame } from './LandmarkFeed';

const frame = (t: number, bodyFresh = false): TrackingFrame => ({
  t,
  video: { width: 640, height: 480 },
  mirrored: true,
  hand: null,
  body: bodyFresh ? { landmarks: [], tracked: true, fresh: true } : null,
});

describe('LandmarkFeed', () => {
  it('keeps the newest frames in order within its capacity', () => {
    const feed = new LandmarkFeed(3);
    expect(feed.latest()).toBeNull();
    [1, 2, 3, 4, 5].forEach((t) => feed.publish(frame(t)));
    expect(feed.latest()?.t).toBe(5);
    expect(feed.recent().map((f) => f.t)).toEqual([3, 4, 5]);
    expect(feed.recent(2).map((f) => f.t)).toEqual([4, 5]);
  });
  it('notifies subscribers until they unsubscribe', () => {
    const feed = new LandmarkFeed();
    const fn = vi.fn();
    const off = feed.subscribe(fn);
    feed.publish(frame(1));
    off();
    feed.publish(frame(2));
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it('measures frame rate and body inference rate separately', () => {
    const feed = new LandmarkFeed();
    for (let i = 0; i < 60; i++) feed.publish(frame(i * 33.3, i % 2 === 0));
    expect(feed.stats.fps).toBeCloseTo(30, 0);
    expect(feed.stats.bodyHz).toBeCloseTo(15, 0);
  });
  it('clear() empties the buffer (new camera session)', () => {
    const feed = new LandmarkFeed();
    feed.publish(frame(1));
    feed.clear();
    expect(feed.latest()).toBeNull();
    expect(feed.recent()).toEqual([]);
  });
});
