// Look-ahead step clock (the "tale of two clocks" pattern): a coarse JS timer
// schedules sample-accurate Web Audio events slightly ahead of time, so UI work
// on the main thread never makes the music stumble.

export class StepClock {
  /**
   * @param {AudioContext} ctx
   * @param {{bpm:number, stepsPerBeat?:number, swing?:number, onStep:(step:number,time:number,dur:number)=>void}} o
   */
  constructor(ctx, { bpm, stepsPerBeat = 4, swing = 0, onStep }) {
    this.ctx = ctx;
    this.bpm = bpm;
    this.stepsPerBeat = stepsPerBeat;
    this.swing = swing; // 0..0.33 of a step, applied to off-beat steps
    this.onStep = onStep;
    this.lookahead = 0.14;
    this.interval = 25;
    this.timer = 0;
    this.running = false;
  }

  get stepDur() {
    return 60 / this.bpm / this.stepsPerBeat;
  }

  start(at = this.ctx.currentTime + 0.08) {
    this.stop();
    this.running = true;
    this.step = 0;
    this.next = at;
    this.tick();
  }

  tick = () => {
    if (!this.running) return;
    const horizon = this.ctx.currentTime + this.lookahead;
    // If the tab stalled (e.g. a long GC), skip ahead instead of bursting notes.
    if (this.next < this.ctx.currentTime - 0.25) this.next = this.ctx.currentTime + 0.02;
    while (this.next < horizon) {
      const d = this.stepDur;
      const t = this.next + (this.step % 2 ? this.swing * d : 0);
      try {
        this.onStep(this.step, t, d);
      } catch (err) {
        console.error('[clock]', err);
      }
      this.step++;
      this.next += d;
    }
    this.timer = setTimeout(this.tick, this.interval);
  };

  stop() {
    this.running = false;
    clearTimeout(this.timer);
  }
}
