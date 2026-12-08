import * as THREE from 'three';
import { ITEMS, type ItemKind } from '../data/items';
import { STACK } from './config';
import type { Tweens } from './Tweens';

interface Carried {
  kind: ItemKind;
  obj: THREE.Object3D;
  targetY: number;
}

// The tower of items on the chef's back. Capacity-limited; order does not matter.
// Visual wobble is a damped spring driven by the player's acceleration in local space.
export class Stack {
  readonly root = new THREE.Group();
  private items: Carried[] = [];
  private reserved = 0;
  private reservedHeight = 0;

  private lean = new THREE.Vector2();
  private leanVel = new THREE.Vector2();
  private prevVel = new THREE.Vector3();
  private sway = 0;

  constructor(
    parent: THREE.Object3D,
    private readonly tweens: Tweens,
    public capacity: number = STACK.startCapacity,
  ) {
    this.root.position.set(0, STACK.baseY, STACK.backZ);
    parent.add(this.root);
  }

  get count() {
    return this.items.length + this.reserved;
  }

  get isFull() {
    return this.count >= this.capacity;
  }

  /** Kinds carried, bottom to top (for saving). */
  get kinds(): ItemKind[] {
    return this.items.map((c) => c.kind);
  }

  has(kind: ItemKind) {
    return this.items.some((c) => c.kind === kind);
  }

  /** Fly a world-space item onto the top of the stack. Caller must check isFull first. */
  receive(obj: THREE.Object3D, kind: ItemKind) {
    const slotY = this.topY() + this.reservedHeight;
    this.reserved++;
    this.reservedHeight += ITEMS[kind].stackHeight;
    const world = new THREE.Vector3();
    this.tweens.arc(obj, () => this.root.localToWorld(world.set(0, slotY, 0)), { spin: true }, () => {
      this.reserved--;
      this.reservedHeight -= ITEMS[kind].stackHeight;
      const y = this.topY();
      this.root.attach(obj);
      obj.position.set(0, y, 0);
      obj.rotation.set(0, 0, 0);
      this.items.push({ kind, obj, targetY: y });
      // Squash on landing for a satisfying "thunk".
      this.tweens.add(0.18, (k) => {
        const s = 1 + Math.sin(k * Math.PI) * 0.25;
        obj.scale.set(s, 1 / s, s);
      });
    });
  }

  /** Remove the top item of any kind, with its kind; null if empty. */
  takeTop(scene: THREE.Object3D): { obj: THREE.Object3D; kind: ItemKind } | null {
    const c = this.items.pop();
    if (!c) return null;
    scene.attach(c.obj);
    return { obj: c.obj, kind: c.kind };
  }

  /** Remove the highest item whose kind is in the set; returns it with its kind. */
  takeAnyOf(kinds: ReadonlySet<ItemKind>, scene: THREE.Object3D): { obj: THREE.Object3D; kind: ItemKind } | null {
    for (let i = this.items.length - 1; i >= 0; i--) {
      if (!kinds.has(this.items[i].kind)) continue;
      const [c] = this.items.splice(i, 1);
      scene.attach(c.obj);
      this.relayout();
      return { obj: c.obj, kind: c.kind };
    }
    return null;
  }

  /** Remove the highest item of a kind; returns it detached into world space (for flying elsewhere). */
  take(kind: ItemKind, scene: THREE.Object3D): THREE.Object3D | null {
    for (let i = this.items.length - 1; i >= 0; i--) {
      if (this.items[i].kind !== kind) continue;
      const [c] = this.items.splice(i, 1);
      scene.attach(c.obj);
      this.relayout();
      return c.obj;
    }
    return null;
  }

  update(dt: number, velocityWorld: THREE.Vector3, rotY: number) {
    // Acceleration in the player's local frame; the tower leans against it.
    const accel = velocityWorld.clone().sub(this.prevVel).divideScalar(Math.max(dt, 1e-4));
    this.prevVel.copy(velocityWorld);
    const c = Math.cos(-rotY);
    const s = Math.sin(-rotY);
    const ax = accel.x * c + accel.z * s;
    const az = -accel.x * s + accel.z * c;

    const target = new THREE.Vector2(-ax, -az).multiplyScalar(STACK.leanPerAccel);
    target.clampLength(0, STACK.maxLean);
    const k = STACK.springK;
    const d = STACK.springDamp;
    this.leanVel.x += ((target.x - this.lean.x) * k - this.leanVel.x * d) * dt;
    this.leanVel.y += ((target.y - this.lean.y) * k - this.leanVel.y * d) * dt;
    this.lean.addScaledVector(this.leanVel, dt);

    const speed = velocityWorld.length();
    this.sway += dt * (3 + speed * 1.6);
    const swayAmt = Math.min(speed / 7, 1) * 0.04;

    this.items.forEach((it, i) => {
      const f = Math.pow(i + 1, 1.5) * 0.08;
      it.obj.position.x = this.lean.x * f + Math.sin(this.sway + i * 0.5) * swayAmt * (i + 1) * 0.5;
      it.obj.position.z = this.lean.y * f;
      it.obj.position.y += (it.targetY - it.obj.position.y) * Math.min(1, dt * 14);
      it.obj.rotation.z = -this.lean.x * 0.15 * (i + 1) * 0.3;
      it.obj.rotation.x = this.lean.y * 0.15 * (i + 1) * 0.3;
    });
  }

  private topY() {
    let y = 0;
    for (const it of this.items) y += ITEMS[it.kind].stackHeight;
    return y;
  }

  private relayout() {
    let y = 0;
    for (const it of this.items) {
      it.targetY = y;
      y += ITEMS[it.kind].stackHeight;
    }
  }
}
