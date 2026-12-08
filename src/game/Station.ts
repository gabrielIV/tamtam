import * as THREE from 'three';
import { ITEMS, type ItemKind } from '../data/items';
import { RECIPES, type MachineKind, type Recipe, type StationDef, type StationLevel } from '../data/stations';
import { createItemMesh } from './Items';
import { FloorPad, ghostFootprint, IconBadge, ProgressBar } from './Signs';
import type { Stack } from './Stack';
import type { Tweens } from './Tweens';
import type { World } from './World';
import type { Zone, Zones } from './Zones';

const std = (color: number, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });

const TABLE = { w: 2.6, h: 1.0, d: 1.4 } as const;
/** Local-frame layout in front of the table (+z = front). */
export const LAYOUT = {
  padZ: TABLE.d / 2 + 1.05,
  padSize: 1.45,
  padRadius: 0.8,
  padX: { 1: [-0.6], 2: [-1.3, 0.2] } as Record<number, number[]>,
  collect: { x: 1.7, z: TABLE.d / 2 + 0.95, radius: 0.85 },
  /** Upgrade pad, a second row further out in front of the table. */
  upgrade: { x: 0, z: TABLE.d / 2 + 2.5 },
};

export interface StationSave {
  id: string;
  unlocked: boolean;
  level: number;
  piles: Partial<Record<ItemKind, number>>;
  outputs: number;
}

interface InputPad {
  kind: ItemKind;
  center: THREE.Vector3;
  pad: FloorPad;
  zone: Zone;
  pile: THREE.Object3D[];
}

/**
 * A workstation with one fixed recipe.
 *
 * Inputs: each ingredient has its own floor pad in front of the table, showing that ingredient.
 * Standing on a pad unloads matching items from the stack; they pile up on the pad (pileCap).
 * The machine pulls a batch from the piles whenever it is idle and its tray has room.
 * Output: finished items sit on the tray; a ring by the tray hands them to the player.
 * Signage is in world space: a camera-facing badge (product + level stars) and a progress bar.
 */
export class Station {
  readonly def: StationDef;
  readonly recipe: Recipe;
  readonly group = new THREE.Group();

  level = 1;
  private unlocked = false;
  private crafting = false;
  private craftT = 0;
  private outputs: THREE.Object3D[] = [];
  private readonly inputs: InputPad[] = [];
  private readonly collectZone: Zone;
  /** Centre of the collection ring by the tray (staff stand here to pick up). */
  readonly collectPoint: THREE.Vector3;

  private readonly machine: Machine;
  private readonly mouth = new THREE.Vector3();
  private readonly badge: IconBadge;
  private readonly bar = new ProgressBar(1.0);
  private readonly collider: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** Grey footprint shown while locked. */
  private readonly ghost: THREE.Mesh;

  constructor(
    def: StationDef,
    private readonly scene: THREE.Scene,
    private readonly tweens: Tweens,
    private readonly stack: Stack,
    zones: Zones,
    private readonly world: World,
  ) {
    this.def = def;
    this.recipe = RECIPES[def.recipe];

    // Table
    const body = new THREE.Mesh(new THREE.BoxGeometry(TABLE.w, TABLE.h - 0.12, TABLE.d), std(0xf2a65a, 0.7));
    body.position.y = (TABLE.h - 0.12) / 2;
    const top = new THREE.Mesh(new THREE.BoxGeometry(TABLE.w + 0.12, 0.12, TABLE.d + 0.12), std(0xfff6e5, 0.5));
    top.position.y = TABLE.h - 0.06;
    const tray = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.04, 0.95), std(0xd9c3a0, 0.6));
    tray.position.set(0.72, TABLE.h + 0.02, 0);
    this.group.add(body, top, tray);

    this.machine = MACHINES[def.machine]();
    this.machine.group.position.set(-0.55, TABLE.h, -0.05);
    this.group.add(this.machine.group);

    this.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
    });
    this.group.position.set(def.x, 0, def.z);
    this.group.rotation.y = def.facing;
    scene.add(this.group);
    this.group.updateMatrixWorld(true);
    this.machine.group.localToWorld(this.mouth.set(0, this.machine.mouthY, 0));

    // Collider (axis-aligned; tables are only placed at 90° steps).
    const sideways = Math.abs(Math.sin(def.facing)) > 0.5;
    const hx = (sideways ? TABLE.d : TABLE.w) / 2;
    const hz = (sideways ? TABLE.w : TABLE.d) / 2;
    // Registered only while unlocked, so the unlock pad on the empty spot can be stood on.
    this.collider = { minX: def.x - hx, maxX: def.x + hx, minZ: def.z - hz, maxZ: def.z + hz };

    // One drop pad per ingredient.
    const kinds = Object.keys(this.recipe.inputs) as ItemKind[];
    const xs = LAYOUT.padX[kinds.length] ?? kinds.map((_, i) => -1.15 + i * 1.25);
    kinds.forEach((kind, i) => {
      const center = this.localPoint(xs[i], LAYOUT.padZ);
      const pad = new FloorPad(ITEMS[kind].icon, '#8d6e63', LAYOUT.padSize);
      pad.mesh.position.set(center.x, 0.11, center.z);
      scene.add(pad.mesh);
      const entry: InputPad = { kind, center, pad, pile: [], zone: null as unknown as Zone };
      entry.zone = zones.add(
        { center, radius: LAYOUT.padRadius, interval: 0.1, onStay: () => this.dropOnto(entry) },
        false,
      );
      this.inputs.push(entry);
    });

    // Collection ring by the tray.
    const c = this.localPoint(LAYOUT.collect.x, LAYOUT.collect.z);
    this.collectPoint = c;
    this.collectZone = zones.add({ center: c, radius: LAYOUT.collect.radius, interval: 0.14, onStay: () => this.handOver() });

    // Locked placeholder: a grey dashed rectangle on the floor where the table will go.
    this.ghost = ghostFootprint(ITEMS[this.recipe.output].icon, TABLE.w, TABLE.d);
    this.ghost.position.set(def.x, 0.115, def.z);
    this.ghost.rotation.z = def.facing; // plane is laid flat, so its z-rotation is world yaw
    scene.add(this.ghost);

    // World-space signage.
    this.badge = new IconBadge(ITEMS[this.recipe.output].icon);
    this.badge.mesh.position.set(def.x, 2.7, def.z);
    this.bar.group.position.set(def.x, 1.9, def.z);
    scene.add(this.badge.mesh, this.bar.group);

    this.setLevel(1);
    this.setUnlocked(def.levels[0].cost === 0);
  }

  // ---------- Unlock / upgrade API (driven by price pads in step 4) ----------

  get isUnlocked() {
    return this.unlocked;
  }

  get stats(): StationLevel {
    return this.def.levels[this.level - 1];
  }

  get unlockCost() {
    return this.def.levels[0].cost;
  }

  /** Cost of the next level, or null at max level. */
  get nextUpgradeCost(): number | null {
    return this.def.levels[this.level]?.cost ?? null;
  }

  get craftTime() {
    return this.recipe.time * this.stats.timeMul;
  }

  /** World position (y=0) in the table's local frame, e.g. for placing pads. */
  localPoint(x: number, z: number): THREE.Vector3 {
    // Uses position + facing only, never the group's scale (which pop-in animations change).
    const c = Math.cos(this.def.facing);
    const s = Math.sin(this.def.facing);
    return new THREE.Vector3(this.def.x + x * c + z * s, 0, this.def.z - x * s + z * c);
  }

  setUnlocked(on: boolean) {
    this.unlocked = on;
    const i = this.world.colliders.indexOf(this.collider);
    if (on && i < 0) this.world.colliders.push(this.collider);
    if (!on && i >= 0) this.world.colliders.splice(i, 1);
    this.group.visible = on;
    this.ghost.visible = !on;
    this.badge.mesh.visible = on;
    this.collectZone.enabled = on;
    for (const inp of this.inputs) {
      inp.zone.enabled = on;
      inp.pad.mesh.visible = on;
    }
    if (!on) this.bar.group.visible = false;
    if (on) this.tweens.pop(this.group, 0.45);
  }

  setLevel(level: number) {
    this.level = THREE.MathUtils.clamp(level, 1, this.def.levels.length);
    this.badge.setLevel(this.level);
  }

  // ---------- Save / load ----------

  snapshot(): StationSave {
    const piles: Partial<Record<ItemKind, number>> = {};
    for (const inp of this.inputs) piles[inp.kind] = inp.pile.length;
    return { id: this.def.id, unlocked: this.unlocked, level: this.level, piles, outputs: this.outputs.length };
  }

  restore(s: StationSave) {
    this.setLevel(s.level);
    if (s.unlocked !== this.unlocked) this.setUnlocked(s.unlocked);
    if (!s.unlocked) return;
    for (const inp of this.inputs) {
      const n = Math.min(s.piles[inp.kind] ?? 0, this.stats.pileCap);
      for (let i = 0; i < n; i++) {
        const obj = createItemMesh(inp.kind);
        obj.position.copy(this.pileSlot(inp, inp.pile.length));
        this.scene.add(obj);
        inp.pile.push(obj);
      }
    }
    for (let i = 0; i < Math.min(s.outputs, this.stats.outputCap); i++) this.spawnOutput();
  }

  /** Human-readable effect of the next level, for the upgrade menu. */
  describeNextLevel(): string | null {
    const next = this.def.levels[this.level];
    if (!next) return null;
    const cur = this.stats;
    const t = (m: number) => `${(this.recipe.time * m).toFixed(1)}s`;
    return `${t(cur.timeMul)} → ${t(next.timeMul)} · tray ${cur.outputCap}→${next.outputCap} · pile ${cur.pileCap}→${next.pileCap}`;
  }

  /** Returns true if upgraded. Paying is the caller's job. */
  upgrade(): boolean {
    if (this.nextUpgradeCost === null) return false;
    this.setLevel(this.level + 1);
    this.tweens.add(0.35, (k) => {
      const s = 1 + Math.sin(k * Math.PI) * 0.12;
      this.group.scale.set(s, 1 / s, s);
    });
    return true;
  }

  // ---------- Simulation ----------

  update(dt: number, t: number, camera: THREE.Camera) {
    if (!this.unlocked) return;

    if (!this.crafting && this.outputs.length < this.stats.outputCap && this.hasBatch()) {
      for (const inp of this.inputs) {
        const n = this.recipe.inputs[inp.kind] ?? 0;
        for (let i = 0; i < n; i++) {
          const obj = inp.pile.pop()!;
          this.tweens.arc(obj, () => this.mouth, { duration: 0.3, height: 1.0 }, () => {
            this.tweens.add(0.1, (s) => obj.scale.setScalar(1 - s), () => obj.removeFromParent());
          });
        }
      }
      this.machine.gulp();
      this.crafting = true;
      this.craftT = 0;
    }

    if (this.crafting) {
      this.craftT += dt;
      if (this.craftT >= this.craftTime) {
        this.crafting = false;
        this.spawnOutput();
      }
    }

    this.machine.animate(t, dt, this.crafting);
    this.badge.face(camera);
    this.bar.set(this.crafting ? this.craftT / this.craftTime : null, camera);
    for (const inp of this.inputs) {
      inp.pad.set(`${inp.pile.length}/${this.stats.pileCap}`, inp.pile.length >= this.stats.pileCap);
    }
  }

  private hasBatch() {
    return this.inputs.every((inp) => inp.pile.length >= (this.recipe.inputs[inp.kind] ?? 0));
  }

  /** Room left on the drop pad for an ingredient (0 if this station doesn't use it or is locked). */
  pileRoom(kind: ItemKind): number {
    const inp = this.inputs.find((p) => p.kind === kind);
    if (!inp || !this.unlocked) return 0;
    return this.stats.pileCap - inp.pile.length;
  }

  /** Drop-pad centre for an ingredient (helpers walk here). */
  padCenter(kind: ItemKind): THREE.Vector3 | null {
    return this.inputs.find((p) => p.kind === kind)?.center ?? null;
  }

  /** Add a world-space item to an ingredient pile (used by helpers). Returns false if no room. */
  addToPile(kind: ItemKind, obj: THREE.Object3D): boolean {
    const inp = this.inputs.find((p) => p.kind === kind);
    if (!inp || this.pileRoom(kind) <= 0) return false;
    this.scene.attach(obj);
    this.placeOnPile(inp, obj);
    return true;
  }

  /** Player on an input pad: unload one matching item onto the pile. */
  private dropOnto(inp: InputPad) {
    if (inp.pile.length >= this.stats.pileCap) return;
    const obj = this.stack.take(inp.kind, this.scene);
    if (!obj) return;
    this.placeOnPile(inp, obj);
  }

  private pileSlot(inp: InputPad, i: number): THREE.Vector3 {
    const layer = Math.floor(i / 4);
    const k = i % 4;
    return new THREE.Vector3(
      inp.center.x + ((k % 2) - 0.5) * 0.42,
      0.12 + layer * ITEMS[inp.kind].stackHeight * 0.95,
      inp.center.z + (Math.floor(k / 2) - 0.5) * 0.42,
    );
  }

  private placeOnPile(inp: InputPad, obj: THREE.Object3D) {
    const target = this.pileSlot(inp, inp.pile.length);
    inp.pile.push(obj);
    this.tweens.arc(obj, () => target, { duration: 0.25, height: 1.0 }, () => obj.rotation.set(0, Math.random() * 6.28, 0));
  }

  get outputCount() {
    return this.outputs.length;
  }

  /** Remove one finished item into world space (used by staff that move intermediates). */
  takeOutput(): THREE.Object3D | null {
    const obj = this.outputs.pop();
    if (!obj) return null;
    this.scene.attach(obj);
    return obj;
  }

  /** Player at the collection ring: take one finished item. */
  private handOver() {
    if (this.outputs.length === 0 || this.stack.isFull) return;
    const obj = this.outputs.pop()!;
    this.scene.attach(obj);
    this.stack.receive(obj, this.recipe.output);
  }

  private spawnOutput() {
    const i = this.outputs.length;
    const col = i % 3;
    const row = Math.floor(i / 3);
    const obj = createItemMesh(this.recipe.output);
    obj.position.set(0.42 + col * 0.3, TABLE.h + 0.04, 0.22 - row * 0.44);
    this.group.add(obj);
    this.outputs.push(obj);
    this.tweens.pop(obj, 0.35);
  }
}

// ---------- Machines (primitives; swap for real models later) ----------

interface Machine {
  group: THREE.Group;
  /** Local height where ingredients disappear into the machine. */
  mouthY: number;
  animate: (t: number, dt: number, working: boolean) => void;
  gulp: () => void;
}

function machineBase(): { group: THREE.Group; gulp: () => void; settle: (dt: number) => number } {
  const state = { squash: 0 };
  return {
    group: new THREE.Group(),
    gulp: () => (state.squash = 1),
    settle: (dt) => {
      state.squash = Math.max(0, state.squash - dt * 5);
      return state.squash;
    },
  };
}

function bounce(group: THREE.Group, t: number, working: boolean, squash: number) {
  const w = working ? Math.sin(t * 22) * 0.04 : 0;
  const s = 1 + w + Math.sin(squash * Math.PI) * 0.12;
  group.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
}

const MACHINES: Record<MachineKind, () => Machine> = {
  juicer: () => {
    const b = machineBase();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.35, 20), std(0xff9f1c, 0.45));
    base.position.y = 0.175;
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.32, 0.2, 20, 1, true), std(0xffffff, 0.3));
    bowl.position.y = 0.45;
    (bowl.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    const reamer = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.3, 10), std(0xfff2a8, 0.4));
    reamer.position.y = 0.55;
    const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.25, 8), std(0xff9f1c, 0.45));
    spout.rotation.x = Math.PI / 2;
    spout.position.set(0, 0.2, 0.5);
    b.group.add(base, bowl, reamer, spout);
    return {
      group: b.group,
      mouthY: 0.6,
      gulp: b.gulp,
      animate: (t, dt, working) => {
        if (working) reamer.rotation.y += dt * 18;
        bounce(b.group, t, working, b.settle(dt));
      },
    };
  },

  blender: () => {
    const b = machineBase();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.35, 0.6), std(0x4a4e69, 0.5));
    base.position.y = 0.175;
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 12), std(0xff5a5f, 0.4));
    knob.rotation.x = Math.PI / 2;
    knob.position.set(0, 0.18, 0.31);
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.3, 0.22, 0.75, 16, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
    );
    jar.position.y = 0.73;
    jar.castShadow = false;
    const fill = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.21, 0.4, 16), std(0xff7eb3, 0.25));
    fill.position.y = 0.56;
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.31, 0.07, 16), std(0x4a4e69, 0.5));
    lid.position.y = 1.13;
    b.group.add(base, knob, jar, fill, lid);
    return {
      group: b.group,
      mouthY: 1.15,
      gulp: b.gulp,
      animate: (t, dt, working) => {
        fill.rotation.y += dt * (working ? 25 : 0);
        fill.scale.y = working ? 1 + Math.sin(t * 30) * 0.08 : 1;
        b.group.rotation.z = working ? Math.sin(t * 40) * 0.03 : 0;
        bounce(b.group, t, false, b.settle(dt));
      },
    };
  },

  mixer: () => {
    const b = machineBase();
    const pink = std(0xff8fab, 0.45);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.12, 0.55), pink);
    foot.position.y = 0.06;
    const column = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.75, 0.3), pink);
    column.position.set(-0.25, 0.45, 0);
    const head = new THREE.Group();
    const headBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.45, 4, 12), pink);
    headBody.rotation.z = Math.PI / 2;
    const whisk = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.3, 6), std(0xdddddd, 0.3));
    whisk.position.set(0.22, -0.2, 0);
    head.add(headBody, whisk);
    head.position.set(-0.05, 0.85, 0);
    const bowl = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0xdfe7ef, roughness: 0.2, metalness: 0.3, side: THREE.DoubleSide }),
    );
    bowl.position.set(0.17, 0.38, 0);
    b.group.add(foot, column, head, bowl);
    return {
      group: b.group,
      mouthY: 0.45,
      gulp: b.gulp,
      animate: (t, dt, working) => {
        whisk.rotation.y += dt * (working ? 30 : 0);
        head.rotation.z = working ? Math.sin(t * 12) * 0.05 : 0;
        bounce(b.group, t, false, b.settle(dt));
      },
    };
  },

  oven: () => {
    const b = machineBase();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.75, 0.75), std(0xe9ecef, 0.45));
    body.position.y = 0.375;
    const windowMat = new THREE.MeshStandardMaterial({ color: 0x2b2230, emissive: 0xff7a1a, emissiveIntensity: 0, roughness: 0.2 });
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.35, 0.02), windowMat);
    win.position.set(0, 0.36, 0.38);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.06), std(0x6c757d, 0.3));
    handle.position.set(0, 0.62, 0.41);
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.3, 10), std(0x6c757d, 0.4));
    chimney.position.set(0.3, 0.9, -0.2);
    b.group.add(body, win, handle, chimney);
    return {
      group: b.group,
      mouthY: 0.75,
      gulp: b.gulp,
      animate: (t, dt, working) => {
        const target = working ? 1.6 + Math.sin(t * 6) * 0.3 : 0;
        windowMat.emissiveIntensity += (target - windowMat.emissiveIntensity) * Math.min(1, dt * 6);
        bounce(b.group, t, false, b.settle(dt));
      },
    };
  },
};

