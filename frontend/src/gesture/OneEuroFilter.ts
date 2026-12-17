// One Euro filter (Casiez et al., CHI 2012): heavy smoothing while the hand is
// nearly still (kills jitter), little smoothing when it moves fast (avoids lag).

class LowPass {
  private y: number | null = null;
  filter(x: number, alpha: number) {
    this.y = this.y === null ? x : this.y + alpha * (x - this.y);
    return this.y;
  }
  get last() {
    return this.y;
  }
  reset() {
    this.y = null;
  }
}

const alpha = (cutoffHz: number, dt: number) => {
  const tau = 1 / (2 * Math.PI * cutoffHz);
  return 1 / (1 + tau / dt);
};

export class OneEuroFilter {
  private x = new LowPass();
  private dx = new LowPass();
  private lastT: number | null = null;

  constructor(
    public minCutoff = 1.0,
    public beta = 4,
    private dCutoff = 1.0,
  ) {}

  /** `t` in seconds. */
  filter(value: number, t: number) {
    const prev = this.x.last;
    const dt = this.lastT === null ? 1 / 60 : Math.max(t - this.lastT, 1e-3);
    this.lastT = t;
    const rawSpeed = prev === null ? 0 : (value - prev) / dt;
    const speed = this.dx.filter(rawSpeed, alpha(this.dCutoff, dt));
    const cutoff = this.minCutoff + this.beta * Math.abs(speed);
    return this.x.filter(value, alpha(cutoff, dt));
  }

  reset() {
    this.x.reset();
    this.dx.reset();
    this.lastT = null;
  }
}
