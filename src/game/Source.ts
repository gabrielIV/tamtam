import * as THREE from 'three';
import { SOURCES, type IngredientKind, type SourceDef } from '../data/items';
import { createItemMesh } from './Items';
import type { Tweens } from './Tweens';

const std = (color: number, roughness = 0.75) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });

// A garden producer: a charming model plus a pile of items that refills on a timer.
export class Source {
  readonly def: SourceDef;
  readonly pileCenter: THREE.Vector3;
  private readonly model: THREE.Group;
  private readonly animate: (t: number, dt: number) => void;
  private pile: THREE.Object3D[] = [];
  private regenTimer = 0;
  private shake = 0;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly tweens: Tweens,
    kind: IngredientKind,
    modelPos: THREE.Vector3,
    pileCenter: THREE.Vector3,
  ) {
    this.def = SOURCES[kind];
    this.pileCenter = pileCenter.clone();
    const built = BUILDERS[kind]();
    this.model = built.group;
    this.animate = built.animate;
    this.model.position.copy(modelPos);
    // Builders model the front along +x, which faces the kitchen.
    scene.add(this.model);

    // Wooden pallet under the pile.
    const pallet = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 1.3), std(0xc08a55));
    pallet.position.set(pileCenter.x, 0.12, pileCenter.z);
    pallet.castShadow = pallet.receiveShadow = true;
    scene.add(pallet);

    // Start with a full pile so the first visit pays off immediately.
    for (let i = 0; i < this.def.pileCap; i++) this.spawn(false);
  }

  get available() {
    return this.pile.length;
  }

  /** Take one item from the pile (world-space object), or null if empty. */
  harvest(): THREE.Object3D | null {
    const obj = this.pile.pop() ?? null;
    if (obj) this.shake = 1;
    return obj;
  }

  update(dt: number, t: number) {
    if (this.pile.length < this.def.pileCap) {
      this.regenTimer += dt;
      if (this.regenTimer >= this.def.regen) {
        this.regenTimer = 0;
        this.spawn(true);
      }
    } else {
      this.regenTimer = 0;
    }
    this.shake = Math.max(0, this.shake - dt * 4);
    const s = 1 + Math.sin(t * 40) * 0.04 * this.shake;
    this.model.scale.set(s, 2 - s, s);
    this.animate(t, dt);
  }

  private spawn(animated: boolean) {
    const i = this.pile.length;
    const col = i % 3;
    const row = Math.floor(i / 3) % 2;
    const layer = Math.floor(i / 6);
    const obj = createItemMesh(this.def.kind);
    obj.position.set(
      this.pileCenter.x + (row - 0.5) * 0.55,
      0.18 + layer * 0.45,
      this.pileCenter.z + (col - 1) * 0.55,
    );
    obj.rotation.y = Math.random() * Math.PI * 2;
    this.scene.add(obj);
    this.pile.push(obj);
    if (animated) this.tweens.pop(obj);
  }
}

// ---------- Model builders (primitives; swap for real models later) ----------

type Built = { group: THREE.Group; animate: (t: number, dt: number) => void };

function shadowed<T extends THREE.Object3D>(o: T): T {
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) c.castShadow = c.receiveShadow = true;
  });
  return o;
}

const BUILDERS: Record<IngredientKind, () => Built> = {
  fruit: () => {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 1.8, 10), std(0x8a5a35));
    trunk.position.y = 0.9;
    const canopy = new THREE.Group();
    const leafMat = std(0x3fae4f, 0.7);
    const blobs: [number, number, number, number][] = [
      [0, 2.5, 0, 1.45], [0.9, 2.2, 0.3, 0.95], [-0.85, 2.25, -0.2, 1.0], [0.2, 3.25, -0.1, 0.9],
    ];
    for (const [x, y, z, r] of blobs) {
      const b = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), leafMat);
      b.position.set(x, y, z);
      canopy.add(b);
    }
    const orangeMat = std(0xff8a1f, 0.35);
    const og = new THREE.SphereGeometry(0.18, 12, 10);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const o = new THREE.Mesh(og, orangeMat);
      o.position.set(Math.cos(a) * 1.3, 2.2 + Math.sin(i * 2.3) * 0.6, Math.sin(a) * 1.3);
      canopy.add(o);
    }
    g.add(trunk, canopy);
    return {
      group: shadowed(g),
      animate: (t) => {
        canopy.rotation.z = Math.sin(t * 1.3) * 0.03;
      },
    };
  },

  milk: () => {
    const g = new THREE.Group();
    const white = std(0xffffff, 0.7);
    const black = std(0x2b2230, 0.7);
    const pink = std(0xffa8b8, 0.6);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 1.1, 6, 14), white);
    body.rotation.z = Math.PI / 2;
    body.position.y = 1.15;
    const spots: [number, number, number, number][] = [
      [0.3, 1.55, 0.35, 0.32], [-0.45, 1.3, 0.5, 0.28], [-0.2, 1.6, -0.45, 0.3], [0.6, 1.1, -0.45, 0.22],
    ];
    const spotGeo = new THREE.SphereGeometry(1, 12, 8);
    for (const [x, y, z, r] of spots) {
      const sp = new THREE.Mesh(spotGeo, black);
      sp.scale.set(r, r, r * 0.45);
      sp.position.set(x, y, z);
      sp.lookAt(new THREE.Vector3(0, 1.15, 0));
      g.add(sp);
    }
    const head = new THREE.Group();
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 12), white);
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 10), pink);
    snout.scale.set(1.1, 0.8, 0.9);
    snout.position.set(0.32, -0.15, 0);
    const eyeGeo = new THREE.SphereGeometry(0.07, 10, 8);
    const eL = new THREE.Mesh(eyeGeo, black);
    const eR = new THREE.Mesh(eyeGeo, black);
    eL.position.set(0.36, 0.15, 0.2);
    eR.position.set(0.36, 0.15, -0.2);
    const hornGeo = new THREE.ConeGeometry(0.08, 0.25, 8);
    const hornMat = std(0xf6e7c1, 0.6);
    const hL = new THREE.Mesh(hornGeo, hornMat);
    const hR = new THREE.Mesh(hornGeo, hornMat);
    hL.position.set(0, 0.48, 0.22);
    hR.position.set(0, 0.48, -0.22);
    head.add(skull, snout, eL, eR, hL, hR);
    head.position.set(1.15, 1.55, 0);
    const legGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.65, 8);
    for (const [x, z] of [[0.55, 0.32], [0.55, -0.32], [-0.55, 0.32], [-0.55, -0.32]]) {
      const leg = new THREE.Mesh(legGeo, white);
      leg.position.set(x, 0.33, z);
      g.add(leg);
    }
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.6, 6), white);
    tail.position.set(-1.25, 1.2, 0);
    tail.rotation.z = -0.5;
    g.add(body, head, tail);
    return {
      group: shadowed(g),
      animate: (t) => {
        head.rotation.z = Math.sin(t * 1.6) * 0.08 - 0.05;
        head.position.y = 1.55 + Math.sin(t * 1.6) * 0.04;
        tail.rotation.x = Math.sin(t * 3) * 0.4;
      },
    };
  },

  flour: () => {
    const g = new THREE.Group();
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.0, 2.4, 12), std(0xfff1d6));
    tower.position.y = 1.2;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.0, 1.0, 12), std(0xe2574c, 0.6));
    roof.position.y = 2.9;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.8, 0.5), std(0x8a5a35));
    door.position.set(0.88, 0.4, 0);
    const hub = new THREE.Group();
    hub.position.set(0.95, 2.3, 0);
    const bladeMat = std(0xffffff, 0.6);
    const frameMat = std(0x8a5a35);
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.5, 0.08), frameMat);
      pole.position.y = 0.75;
      const sail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.1, 0.38), bladeMat);
      sail.position.set(0, 0.85, 0.22);
      arm.add(pole, sail);
      arm.rotation.x = (i / 4) * Math.PI * 2;
      hub.add(arm);
    }
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), frameMat);
    hub.add(cap);
    g.add(tower, roof, door, hub);
    return {
      group: shadowed(g),
      animate: (_t, dt) => {
        hub.rotation.x += dt * 1.2;
      },
    };
  },
};
