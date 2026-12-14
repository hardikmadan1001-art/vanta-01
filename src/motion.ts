const preference = matchMedia('(prefers-reduced-motion: reduce)');
export const reduced = () => preference.matches;
export const clamp = (value: number, low = 0, high = 1) => Math.min(high, Math.max(low, value));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const outCubic = (t: number) => 1 - (1 - t) ** 3;
export const inOutQuart = (t: number) => t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2;

export function bezier(x1: number, y1: number, x2: number, y2: number) {
  const coordinate = (t: number, a: number, b: number) =>
    3 * (1 - t) ** 2 * t * a + 3 * (1 - t) * t ** 2 * b + t ** 3;
  return (x: number) => {
    let low = 0, high = 1;
    for (let i = 0; i < 15; i++) {
      const t = (low + high) / 2;
      if (coordinate(t, x1, x2) < x) low = t;
      else high = t;
    }
    return coordinate((low + high) / 2, y1, y2);
  };
}

export type Curve = ReadonlyArray<readonly [number, number]>;
export function curveAt(curve: Curve, time: number, logarithmic = false) {
  const end = curve[curve.length - 1];
  if (time >= end[0]) return end[1];
  for (let i = 1; i < curve.length; i++) {
    const [x0, y0] = curve[i - 1];
    const [x1, y1] = curve[i];
    if (time <= x1) {
      const t = clamp((time - x0) / (x1 - x0));
      return logarithmic ? Math.exp(mix(Math.log(y0), Math.log(y1), t)) : mix(y0, y1, t);
    }
  }
  return end[1];
}

type Job = (elapsed: number) => boolean;

export class SceneClock {
  private jobs = new Map<string, { run: Job; start: number }>();
  private frame = 0;
  private stopped = false;

  constructor(private signal: AbortSignal) {
    signal.addEventListener('abort', () => {
      this.stopped = true;
      this.jobs.clear();
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    }, { once: true });
    document.addEventListener('visibilitychange', () => {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
      this.schedule();
    }, { signal });
  }

  run(key: string, callback: Job) {
    if (this.stopped || this.signal.aborted) return;
    this.jobs.set(key, { run: callback, start: performance.now() });
    this.schedule();
  }

  cancel(key: string) { this.jobs.delete(key); }

  private schedule() {
    if (!this.frame && this.jobs.size && !document.hidden && !this.stopped) {
      this.frame = requestAnimationFrame(this.tick);
    }
  }

  private tick = (now: number) => {
    this.frame = 0;
    for (const [key, job] of this.jobs) {
      if (!job.run(Math.max(0, now - job.start)) && this.jobs.get(key) === job) this.jobs.delete(key);
    }
    this.schedule();
  };
}

export function timeout(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    if (signal.aborted || ms === 0) { resolve(); return; }
    const stop = () => { clearTimeout(timer); resolve(); };
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', stop);
      resolve();
    }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });
}
