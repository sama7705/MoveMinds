// Short synthesized cues (no audio files). Browsers may keep audio muted until
// the page has received a user gesture; failures are silently ignored.

type Cue = 'select' | 'correct' | 'wrong';

const CUES: Record<Cue, { freqs: number[]; step: number }> = {
  select: { freqs: [660], step: 0.09 },
  correct: { freqs: [523, 659, 784], step: 0.1 },
  wrong: { freqs: [330, 262], step: 0.16 },
};

let ctx: AudioContext | null = null;

export function playSound(cue: Cue) {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    const { freqs, step } = CUES[cue];
    const start = ctx.currentTime;
    freqs.forEach((f, i) => {
      const osc = ctx!.createOscillator();
      const gain = ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      const t = start + i * step;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + step + 0.08);
      osc.connect(gain).connect(ctx!.destination);
      osc.start(t);
      osc.stop(t + step + 0.1);
    });
  } catch {
    /* audio unavailable */
  }
}
