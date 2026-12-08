import * as THREE from 'three';
import { PALETTE, WORLD } from './config';

const mat = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0 });

// Static environment: grass, garden plot, tiled kitchen floor, low walls, border trees.
export class World {
  readonly group = new THREE.Group();
  /** Axis-aligned boxes (x/z min-max) the player cannot walk through. */
  readonly colliders: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];

  constructor(scene: THREE.Scene) {
    this.buildGround();
    this.buildGarden();
    this.buildKitchen();
    this.buildTrees();
    scene.add(this.group);
  }

  private buildGround() {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), mat(PALETTE.grass));
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.group.add(ground);

    // Sandy path joining garden and kitchen.
    const path = new THREE.Mesh(new THREE.BoxGeometry(6, 0.04, 3.2), mat(PALETTE.path));
    path.position.set(-3, 0.02, 0);
    path.receiveShadow = true;
    this.group.add(path);
  }

  private buildGarden() {
    const { x, z, w, d } = WORLD.garden;
    const soil = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), mat(PALETTE.grassDark));
    soil.position.set(x, 0.03, z);
    soil.receiveShadow = true;
    this.group.add(soil);
  }

  private buildKitchen() {
    const { x, z, w, d } = WORLD.kitchen;
    const floor = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.1, d),
      new THREE.MeshStandardMaterial({ map: tileTexture(w, d), roughness: 0.9 }),
    );
    floor.position.set(x, 0.05, z);
    floor.receiveShadow = true;
    this.group.add(floor);

    // Low walls on three sides; the side facing the garden has a doorway.
    const h = 1.1;
    const t = 0.5;
    const x0 = x - w / 2;
    const x1 = x + w / 2;
    const z0 = z - d / 2;
    const z1 = z + d / 2;
    const door = 4;
    this.wall(x, z0, w + t, t, h); // back
    // Front wall has an opening filled by the serving counter.
    const { x: cx, w: cw } = WORLD.counter;
    const left0 = x0 - t / 2;
    const right1 = x1 + t / 2;
    const openL = cx - cw / 2;
    const openR = cx + cw / 2;
    this.wall((left0 + openL) / 2, z1, openL - left0, t, h);
    this.wall((openR + right1) / 2, z1, right1 - openR, t, h);
    this.buildCounter(cx, z1, cw);
    // Right wall in three parts; the middle one becomes the door to the dining room.
    const { z0: dz0, z1: dz1 } = WORLD.eastDoor;
    this.wall(x1, (z0 + dz0) / 2, t, dz0 - z0, h);
    this.eastDoor = this.wall(x1, (dz0 + dz1) / 2, t, dz1 - dz0, h);
    this.wall(x1, (dz1 + z1) / 2, t, z1 - dz1, h);
    const seg = (d - door) / 2;
    this.wall(x0, z0 + seg / 2, t, seg, h); // left, upper segment
    this.wall(x0, z1 - seg / 2, t, seg, h); // left, lower segment
  }

  private buildCounter(cx: number, cz: number, cw: number) {
    const depth = 1.0;
    const height = 1.05;
    const body = new THREE.Mesh(new THREE.BoxGeometry(cw, height - 0.12, depth), mat(0xff8fab));
    body.position.set(cx, (height - 0.12) / 2, cz);
    const top = new THREE.Mesh(new THREE.BoxGeometry(cw + 0.2, 0.12, depth + 0.2), mat(0xfff6e5));
    top.position.set(cx, height - 0.06, cz);
    // Striped front panel makes the serving window read from far away (an awning would hide customers).
    const stripeMat = mat(0xffffff);
    const stripes = new THREE.Group();
    const n = 10;
    for (let i = 0; i < n; i += 2) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(cw / n, height - 0.2, 0.04), stripeMat);
      stripe.position.set(cx - cw / 2 + (i + 0.5) * (cw / n), (height - 0.12) / 2, cz + depth / 2 + 0.01);
      stripes.add(stripe);
    }
    for (const m of [body, top]) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
    this.group.add(body, top, stripes);
    this.colliders.push({ minX: cx - cw / 2, maxX: cx + cw / 2, minZ: cz - depth / 2, maxZ: cz + depth / 2 });
  }

  private eastDoor: { meshes: THREE.Object3D[]; collider: World['colliders'][number] } | null = null;

  /** Remove the east wall segment so the kitchen opens into the dining room. */
  openEastDoor() {
    if (!this.eastDoor) return;
    for (const m of this.eastDoor.meshes) m.removeFromParent();
    const i = this.colliders.indexOf(this.eastDoor.collider);
    if (i >= 0) this.colliders.splice(i, 1);
    this.eastDoor = null;
  }

  /** Add a wall (used by expansions). */
  addWall(cx: number, cz: number, sx: number, sz: number, h = 1.1) {
    return this.wall(cx, cz, sx, sz, h);
  }

  private wall(cx: number, cz: number, sx: number, sz: number, h: number) {
    const body = new THREE.Mesh(new THREE.BoxGeometry(sx, h, sz), mat(PALETTE.wall));
    body.position.set(cx, h / 2, cz);
    body.castShadow = true;
    body.receiveShadow = true;
    const trim = new THREE.Mesh(new THREE.BoxGeometry(sx + 0.08, 0.14, sz + 0.08), mat(PALETTE.wallTrim));
    trim.position.set(cx, h + 0.07, cz);
    trim.castShadow = true;
    this.group.add(body, trim);
    const collider = { minX: cx - sx / 2, maxX: cx + sx / 2, minZ: cz - sz / 2, maxZ: cz + sz / 2 };
    this.colliders.push(collider);
    return { meshes: [body, trim], collider };
  }

  private buildTrees() {
    // Instanced so a full ring of trees costs two draw calls.
    const spots: THREE.Vector3[] = [];
    const r = WORLD.halfSize;
    for (let a = -r; a <= r; a += 3.2) {
      spots.push(new THREE.Vector3(a, 0, -r), new THREE.Vector3(a, 0, r));
      spots.push(new THREE.Vector3(-r, 0, a), new THREE.Vector3(r, 0, a));
    }
    // Keep the east edge clear beside the dining room so trees never hide it.
    for (let i = spots.length - 1; i >= 0; i--) {
      const p = spots[i];
      if (p.x > 13 && p.z > -11 && p.z < 13) spots.splice(i, 1);
    }
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.32, 1.2, 8), mat(PALETTE.treeTrunk), spots.length);
    const leaves = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.3, 0), mat(PALETTE.treeLeaf), spots.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    spots.forEach((p, i) => {
      const jitter = new THREE.Vector3((Math.random() - 0.5) * 1.2, 0, (Math.random() - 0.5) * 1.2);
      const pos = p.clone().add(jitter);
      const s = 0.8 + Math.random() * 0.5;
      m.compose(pos.clone().setY(0.6 * s), q, new THREE.Vector3(s, s, s));
      trunks.setMatrixAt(i, m);
      q.setFromEuler(new THREE.Euler(0, Math.random() * Math.PI, 0));
      m.compose(pos.clone().setY(1.9 * s), q, new THREE.Vector3(s, s * 1.1, s));
      leaves.setMatrixAt(i, m);
      q.identity();
    });
    trunks.castShadow = leaves.castShadow = true;
    this.group.add(trunks, leaves);
  }
}

function tileTexture(w: number, d: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = `#${PALETTE.kitchenFloor.toString(16).padStart(6, '0')}`;
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = `#${PALETTE.kitchenTileLine.toString(16).padStart(6, '0')}`;
  g.lineWidth = 6;
  g.strokeRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(w / 1.6, d / 1.6);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
