// Floating touch joystick (appears where the finger lands) plus WASD/arrow keys.
// Exposes a screen-space vector: x = right, y = up, magnitude 0..1.

const MAX_RADIUS = 50; // px of knob travel for full speed
const DEAD_ZONE = 0.12;

export class Input {
  readonly move = { x: 0, y: 0 };

  private pointerId: number | null = null;
  private origin = { x: 0, y: 0 };
  private stick = { x: 0, y: 0 };
  private keys = new Set<string>();

  constructor(
    private readonly base: HTMLElement,
    private readonly knob: HTMLElement,
  ) {
    window.addEventListener('pointerdown', (e) => this.onDown(e));
    window.addEventListener('pointermove', (e) => this.onMove(e));
    window.addEventListener('pointerup', (e) => this.onUp(e));
    window.addEventListener('pointercancel', (e) => this.onUp(e));
    window.addEventListener('keydown', (e) => this.keys.add(e.key.toLowerCase()));
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
  }

  update() {
    let kx = 0;
    let ky = 0;
    if (this.keys.has('a') || this.keys.has('arrowleft')) kx -= 1;
    if (this.keys.has('d') || this.keys.has('arrowright')) kx += 1;
    if (this.keys.has('w') || this.keys.has('arrowup')) ky += 1;
    if (this.keys.has('s') || this.keys.has('arrowdown')) ky -= 1;

    let x = this.stick.x + kx;
    let y = this.stick.y + ky;
    const len = Math.hypot(x, y);
    if (len < DEAD_ZONE) {
      x = 0;
      y = 0;
    } else if (len > 1) {
      x /= len;
      y /= len;
    }
    this.move.x = x;
    this.move.y = y;
  }

  private onDown(e: PointerEvent) {
    if (this.pointerId !== null) return;
    // Taps on HUD buttons and menus must not start the joystick.
    if ((e.target as Element | null)?.closest?.('[data-ui]')) return;
    this.pointerId = e.pointerId;
    this.origin = { x: e.clientX, y: e.clientY };
    this.base.style.left = `${e.clientX}px`;
    this.base.style.top = `${e.clientY}px`;
    this.base.classList.add('active');
    this.setKnob(0, 0);
  }

  private onMove(e: PointerEvent) {
    if (e.pointerId !== this.pointerId) return;
    let dx = e.clientX - this.origin.x;
    let dy = e.clientY - this.origin.y;
    const d = Math.hypot(dx, dy);
    if (d > MAX_RADIUS) {
      dx = (dx / d) * MAX_RADIUS;
      dy = (dy / d) * MAX_RADIUS;
    }
    this.setKnob(dx, dy);
    this.stick = { x: dx / MAX_RADIUS, y: -dy / MAX_RADIUS };
  }

  private onUp(e: PointerEvent) {
    if (e.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.stick = { x: 0, y: 0 };
    this.base.classList.remove('active');
  }

  private setKnob(dx: number, dy: number) {
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }
}
