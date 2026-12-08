import * as THREE from 'three';
import type { ItemKind } from '../data/items';
import { PASS_LEVELS } from '../data/progression';
import { RECIPES } from '../data/stations';
import { PASS } from './config';
import { createItemMesh } from './Items';
import { FloorPad } from './Signs';
import type { Stack } from './Stack';
import type { Tweens } from './Tweens';
import type { World } from './World';
import type { Zones } from './Zones';

/** Products customers buy (recipe outputs with a sale value). */
export const SELLABLE: ReadonlySet<ItemKind> = new Set(
  Object.values(RECIPES)
    .filter((r) => r.value > 0)
    .map((r) => r.output as ItemKind),
);

const wood = new THREE.MeshStandardMaterial({ color: 0xc08a55, roughness: 0.7 });

/**
 * The pass: a shelf behind the counter. The player unloads finished products onto it from the
 * PASS pad; the server takes the front customer's order from here. Keeping it stocked with the
 * right mix is the player's job once a server is hired.
 */
export class PassShelf {
  private items: { obj: THREE.Object3D; kind: ItemKind }[] = [];
  private readonly group = new THREE.Group();
  private readonly pad: FloorPad;
  level = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly tweens: Tweens,
    private readonly stack: Stack,
    zones: Zones,
    world: World,
  ) {
    const { x, z, w } = PASS.shelf;
    const d = 0.6;
    for (const y of [0.05, 0.62, 1.19]) {
      const board = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), wood);
      board.position.y = y;
      this.group.add(board);
    }
    for (const sx of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.25, d), wood);
      side.position.set((sx * w) / 2, 0.62, 0);
      this.group.add(side);
    }
    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
    });
    this.group.position.set(x, 0, z);
    scene.add(this.group);
    world.colliders.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2 });

    this.pad = new FloorPad('🛎️', '#ff8fab', 1.45);
    this.pad.mesh.position.set(PASS.pad.x, 0.115, PASS.pad.z);
    scene.add(this.pad.mesh);
    zones.add({ center: new THREE.Vector3(PASS.pad.x, 0, PASS.pad.z), radius: 0.8, interval: 0.1, onStay: () => this.stockOne() }, false);
    this.render();
  }

  get capacity(): number {
    return PASS_LEVELS[this.level].capacity;
  }

  /** Apply a capacity level; items are re-laid into the new grid. */
  setLevel(level: number) {
    this.level = Math.max(0, Math.min(level, PASS_LEVELS.length - 1));
    this.relayout();
    this.render();
  }

  get count() {
    return this.items.length;
  }

  has(kind: ItemKind): boolean {
    return this.items.some((i) => i.kind === kind);
  }

  /** Remove one item of a kind (world space), or null. */
  take(kind: ItemKind): THREE.Object3D | null {
    const i = this.items.map((x) => x.kind).lastIndexOf(kind);
    if (i < 0) return null;
    const [it] = this.items.splice(i, 1);
    this.scene.attach(it.obj);
    this.relayout();
    this.render();
    return it.obj;
  }

  /** Put an item back (e.g. the server was holding it when the order changed). */
  put(obj: THREE.Object3D, kind: ItemKind): boolean {
    if (this.items.length >= this.capacity) return false;
    this.place(obj, kind, true);
    return true;
  }

  get kinds(): ItemKind[] {
    return this.items.map((i) => i.kind);
  }

  restore(kinds: ItemKind[]) {
    for (const kind of kinds.slice(0, this.capacity)) {
      if (!SELLABLE.has(kind)) continue;
      const obj = createItemMesh(kind);
      this.scene.add(obj);
      this.place(obj, kind, false);
    }
  }

  readonly position = new THREE.Vector3(PASS.shelf.x, 0, PASS.shelf.z - 0.9);

  private stockOne() {
    if (this.items.length >= this.capacity) return;
    const top = this.stack.takeAnyOf(SELLABLE, this.scene);
    if (!top) return;
    this.place(top.obj, top.kind, true);
  }

  private place(obj: THREE.Object3D, kind: ItemKind, animate: boolean) {
    const i = this.items.length;
    this.items.push({ obj, kind });
    const target = this.slot(i);
    const done = () => {
      this.group.attach(obj);
      obj.rotation.set(0, 0, 0);
    };
    if (animate) this.tweens.arc(obj, () => this.group.localToWorld(target.clone()), { duration: 0.25, height: 1 }, done);
    else {
      obj.position.copy(this.group.localToWorld(target.clone()));
      done();
    }
    this.render();
  }

  /** Items per row: 6 until the shelf is upgraded to its largest size, then 8 (packed tighter). */
  private get cols(): number {
    return this.capacity > 18 ? 8 : 6;
  }

  /** Shelf-local slot position: bottom, middle, then top board; left to right. */
  private slot(i: number): THREE.Vector3 {
    const tier = Math.floor(i / this.cols);
    const k = i % this.cols;
    const w = PASS.shelf.w - 0.3;
    return new THREE.Vector3(-w / 2 + (k + 0.5) * (w / this.cols), [0.1, 0.67, 1.24][tier] ?? 1.24, 0.05);
  }

  private relayout() {
    this.items.forEach((it, i) => {
      const t = this.slot(i);
      if (it.obj.parent === this.group) it.obj.position.copy(t);
    });
  }

  private render() {
    this.pad.set(`PASS ${this.items.length}/${this.capacity}`, this.items.length >= this.capacity);
  }
}
