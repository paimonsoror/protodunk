import { AIM_SCALE } from '../sim/constants.ts';
import { onPicture } from '../ui/view.ts';

export interface Pull {
  /** Throw velocity in whole 1/64ths, opposite to the pull. */
  x: number;
  y: number;
  /** 0 to 1. */
  power: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  /** False while the pull is still too short to throw, which is also how a player cancels. */
  live: boolean;
}

/** Feel settings that testers can change with ?tune. `pull` is the length for full power, in CSS pixels. */
export const tuning = { pull: 190, guide: 1 };
const DEAD_ZONE = 14;
/** A touch shorter than this, in milliseconds, that never became a pull is a tap. */
const TAP = 350;

/** Pull back from anywhere and let go. The thumb never has to cover the ball or the ring. */
export class Aim {
  pull: Pull | null = null;
  enabled = false;
  private finger: number | null = null;
  private since = 0;
  private pulled = false;
  private readonly full: () => number;
  constructor(surface: HTMLElement, full: () => number, on: { down(): void; tap(): void; release(p: Pull): void }) {
    this.full = full;
    surface.addEventListener('pointerdown', (e) => {
      if (!this.enabled || this.finger !== null || e.button > 0) return;
      this.finger = e.pointerId;
      try {
        surface.setPointerCapture(e.pointerId);
      } catch {
        // The finger already left. pointerup or pointercancel will follow.
      }
      const { x, y } = onPicture(e);
      this.pull = { x: 0, y: 0, power: 0, fromX: x, fromY: y, toX: x, toY: y, live: false };
      this.since = e.timeStamp;
      this.pulled = false;
      on.down();
    });
    surface.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.finger) this.move(onPicture(e));
    });
    surface.addEventListener('pointerup', (e) => {
      if (e.pointerId !== this.finger) return;
      this.move(onPicture(e));
      const p = this.pull;
      this.cancel();
      if (p?.live) on.release(p);
      else if (!this.pulled && e.timeStamp - this.since < TAP) on.tap();
    });
    const drop = (e: PointerEvent) => {
      if (e.pointerId === this.finger) this.cancel();
    };
    surface.addEventListener('pointercancel', drop);
    surface.addEventListener('lostpointercapture', drop);
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  cancel(): void {
    this.finger = null;
    this.pull = null;
  }
  private move({ x, y }: { x: number; y: number }): void {
    const p = this.pull;
    if (!p) return;
    p.toX = x;
    p.toY = y;
    const dx = p.fromX - x, dy = y - p.fromY, length = Math.hypot(dx, dy);
    p.live = length >= DEAD_ZONE;
    if (p.live) this.pulled = true;
    p.power = Math.min(1, length / tuning.pull);
    const k = (p.power * this.full() * AIM_SCALE) / (length || 1);
    p.x = Math.round(dx * k);
    p.y = Math.round(dy * k);
  }
}
