type Draw = (elapsedMs: number) => void;

// The display clock is independent of the Web Audio scheduler.
const period = 1000 / 30;
export class MeterScheduler {
  private readonly draws = new Set<Draw>();
  private frame: number | null = null;
  private last: number | null = null;
  private next = 0;

  subscribe(draw: Draw) {
    this.draws.add(draw);
    if (this.frame === null) this.frame = requestAnimationFrame(this.tick);
    return () => {
      this.draws.delete(draw);
      if (!this.draws.size && this.frame !== null) {
        cancelAnimationFrame(this.frame);
        this.frame = null;
        this.last = null;
        this.next = 0;
      }
    };
  }

  private tick = (now: number) => {
    if (now + 0.5 >= this.next) {
      const elapsed = this.last === null ? period : now - this.last;
      this.next =
        this.last === null || now - this.next >= period ? now + period : this.next + period;
      this.last = now;
      for (const draw of this.draws) draw(elapsed);
    }
    if (this.draws.size) this.frame = requestAnimationFrame(this.tick);
  };
}
