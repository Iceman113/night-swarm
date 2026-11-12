import type { InputState } from '@night-swarm/shared';

const KEY_DIRECTIONS: Record<string, [number, number]> = {
  KeyW: [0, -1],
  ArrowUp: [0, -1],
  KeyS: [0, 1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

/**
 * Tracks keyboard (WASD / arrows) and touch-drag input.
 * `read()` returns the current direction for the simulation.
 */
export class InputController {
  private pressed = new Set<string>();
  private touchOrigin: { x: number; y: number } | null = null;
  private touchVector: [number, number] = [0, 0];

  constructor(private readonly target: HTMLElement) {}

  attach(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.clear);
    this.target.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
  }

  detach(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.clear);
    this.target.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
  }

  read(): InputState {
    let dx = 0;
    let dy = 0;
    for (const code of this.pressed) {
      const dir = KEY_DIRECTIONS[code];
      if (dir) {
        dx += dir[0];
        dy += dir[1];
      }
    }
    if (dx === 0 && dy === 0 && this.touchOrigin) {
      [dx, dy] = this.touchVector;
    }
    return { dx, dy };
  }

  /** Touch-drag origin, for drawing the virtual joystick. */
  get joystick(): { origin: { x: number; y: number }; vector: [number, number] } | null {
    return this.touchOrigin ? { origin: this.touchOrigin, vector: this.touchVector } : null;
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (KEY_DIRECTIONS[e.code]) {
      this.pressed.add(e.code);
      e.preventDefault();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.pressed.delete(e.code);
  };

  private clear = () => {
    this.pressed.clear();
    this.touchOrigin = null;
    this.touchVector = [0, 0];
  };

  private onPointerDown = (e: PointerEvent) => {
    if (e.pointerType === 'mouse') return;
    const rect = this.target.getBoundingClientRect();
    this.touchOrigin = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    this.touchVector = [0, 0];
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.touchOrigin) return;
    const rect = this.target.getBoundingClientRect();
    const dx = e.clientX - rect.left - this.touchOrigin.x;
    const dy = e.clientY - rect.top - this.touchOrigin.y;
    const len = Math.hypot(dx, dy);
    this.touchVector = len < 8 ? [0, 0] : [dx / len, dy / len];
  };

  private onPointerUp = () => {
    this.touchOrigin = null;
    this.touchVector = [0, 0];
  };
}
