import * as THREE from 'three';
import { DINING } from '../data/dining';
import { ITEMS, type ItemKind } from '../data/items';
import { RECIPES } from '../data/stations';
import { RATING, SHOP } from './config';
import { Customer, waitLevel, type Customers } from './Customers';
import type { Comments } from './Comments';
import type { Economy } from './Economy';
import { createItemMesh } from './Items';
import { FloorPad } from './Signs';
import type { DropTarget, PickupPoint, TableRequest } from './staff/jobs';
import { PricePad } from './PricePad';
import { ghostFootprint } from './Signs';
import type { Stack } from './Stack';
import type { Station } from './Station';
import type { Tweens } from './Tweens';
import type { World } from './World';
import type { Zone, Zones } from './Zones';

const std = (color: number, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness });

type TableState = 'locked' | 'free' | 'occupied' | 'dirty';
type DinerState = 'walking' | 'waiting' | 'eating' | 'leaving';

interface Diner {
  c: Customer;
  state: DinerState;
  path: THREE.Vector3[];
  eatT: number;
  value: number;
  happy: boolean;
}

interface Table {
  index: number;
  pos: THREE.Vector3;
  state: TableState;
  group: THREE.Group;
  ghost: THREE.Mesh;
  zone: Zone;
  diner: Diner | null;
  food: THREE.Object3D | null;
  cash: { obj: THREE.Object3D; value: number }[];
  clearT: number;
  /** Seconds since the plate was left. */
  dirtyT: number;
}

/**
 * The dining room expansion.
 * Locked: a grey footprint east of the kitchen; once a counter server is hired, an expansion
 * price pad appears in the kitchen. Unlocked: the kitchen's east wall opens, two tables are
 * ready and further tables are bought one at a time from floor pads (pressure is chosen).
 * Diners walk in, sit, order; the player serves at the table, then collects the cash left
 * on the table and clears the plate before the table can be used again.
 */
export class Dining {
  unlocked = false;
  private readonly room = new THREE.Group();
  private readonly areaGhost: THREE.Mesh;
  private expansionPad: PricePad | null = null;
  private tablePad: PricePad | null = null;
  private readonly tables: Table[] = [];
  private readonly diners: Diner[] = [];
  private spawnT = 0;
  private camera: THREE.Camera | null = null;
  private readonly p = new THREE.Vector3();
  private tub!: { group: THREE.Group; suds: THREE.Group; zone: Zone };
  private tubKick = 0;
  /** Optional feedback hooks, wired in main. */
  comments: Comments | null = null;
  hasBusboy: () => boolean = () => false;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly tweens: Tweens,
    private readonly economy: Economy,
    private readonly zones: Zones,
    private readonly world: World,
    private readonly stack: Stack,
    private readonly stations: Station[],
    private readonly customers: Customers,
    private readonly playerPos: THREE.Vector3,
    private readonly layer: HTMLElement,
    /** When the expansion is offered (default: a counter server has been hired). */
    private readonly isOffered: () => boolean,
  ) {
    const A = DINING.area;
    const w = A.x1 - A.x0;
    const d = A.z1 - A.z0;
    this.areaGhost = ghostFootprint('🍽️', w, d);
    this.areaGhost.position.set((A.x0 + A.x1) / 2, 0.02, (A.z0 + A.z1) / 2);
    scene.add(this.areaGhost);
    this.buildRoom();
    this.room.visible = false;
    scene.add(this.room);
    DINING.tables.forEach((t, i) => this.tables.push(this.buildTable(i, t.x, t.z)));
    this.buildTub();
  }

  private buildTub() {
    const T = DINING.tub;
    const group = new THREE.Group();
    const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.5, 0.75, 20, 1, true), new THREE.MeshStandardMaterial({ color: 0x6fb7e8, roughness: 0.4, side: THREE.DoubleSide }));
    tub.position.y = 0.375;
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.05, 20), std(0xbfe8ff, 0.1));
    water.position.y = 0.62;
    const suds = new THREE.Group();
    for (let i = 0; i < 7; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.1 + Math.random() * 0.08, 10, 8), std(0xffffff, 0.2));
      const a = (i / 7) * Math.PI * 2;
      b.position.set(Math.cos(a) * 0.3, 0.7, Math.sin(a) * 0.3);
      suds.add(b);
    }
    group.add(tub, water, suds);
    group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
    group.position.set(T.x, 0, T.z);
    this.room.add(group);
    const pad = new FloorPad('🫧', '#6fb7e8', 1.4);
    pad.set('WASH', false);
    pad.mesh.position.set(T.padX, 0.115, T.z);
    this.room.add(pad.mesh);
    const zone = this.zones.add(
      {
        center: new THREE.Vector3(T.padX, 0, T.z),
        radius: 0.8,
        interval: 0.12,
        enabled: false,
        onStay: () => {
          const plate = this.stack.take('plate', this.scene);
          if (plate) this.wash(plate);
        },
      },
      false,
    );
    this.tub = { group, suds, zone };
  }

  // ---------- Unlocking ----------

  get tablesOwned(): number {
    return this.tables.filter((t) => t.state !== 'locked').length;
  }

  unlock(tablesOwned = 2) {
    if (this.unlocked) return;
    this.unlocked = true;
    this.expansionPad?.remove();
    this.expansionPad = null;
    this.areaGhost.visible = false;
    this.room.visible = true;
    this.tweens.pop(this.room, 0.5);
    this.world.openEastDoor();
    this.addRoomWalls();
    this.tub.zone.enabled = true;
    const T = DINING.tub;
    this.world.colliders.push({ minX: T.x - 0.6, maxX: T.x + 0.6, minZ: T.z - 0.6, maxZ: T.z + 0.6 });
    for (let i = 0; i < Math.max(2, tablesOwned); i++) this.unlockTable(this.tables[i], i >= 2);
    this.placeNextTablePad();
  }

  private placeNextTablePad() {
    this.tablePad = null;
    const next = this.tables.find((t) => t.state === 'locked');
    if (!next) return;
    next.ghost.visible = true;
    this.tablePad = new PricePad(this.scene, this.tweens, this.economy, this.zones, this.playerPos, next.pos.clone(), '🍽️', DINING.tables[next.index].cost, () => {
      this.tablePad?.remove();
      this.unlockTable(next, true);
      this.tweens.add(0.5, () => {}, () => this.placeNextTablePad());
    }, { color: '#5cc96b', size: 1.6 });
  }

  private unlockTable(t: Table, animate: boolean) {
    if (t.state !== 'locked') return;
    t.state = 'free';
    t.group.visible = true;
    t.ghost.visible = false;
    t.zone.enabled = true;
    const h = DINING.tableCollider;
    this.world.colliders.push({ minX: t.pos.x - h, maxX: t.pos.x + h, minZ: t.pos.z - h, maxZ: t.pos.z + h });
    if (animate) this.tweens.pop(t.group, 0.4);
  }

  // ---------- Simulation ----------

  update(dt: number, camera: THREE.Camera) {
    this.camera = camera;
    if (!this.unlocked) {
      if (!this.expansionPad && this.isOffered()) {
        this.expansionPad = new PricePad(
          this.scene, this.tweens, this.economy, this.zones, this.playerPos,
          new THREE.Vector3(DINING.expansionPad.x, 0, DINING.expansionPad.z), '🍽️', DINING.expansionCost,
          () => this.unlock(), { color: '#5cc96b', size: 1.9 },
        );
      }
      return;
    }

    // Arrivals: only when a clean table is free; faster with a better rating, like the counter.
    this.spawnT += dt;
    const interval = DINING.spawnEvery * (this.customers.spawnInterval / SHOP.spawnEvery);
    const free = this.tables.filter((t) => t.state === 'free');
    if (this.spawnT >= interval && free.length) {
      const order = this.pickOrder();
      if (order) {
        this.spawnT = 0;
        this.seat(free[Math.floor(Math.random() * free.length)], order);
      }
    }

    for (const t of this.tables) {
      if (t.diner) this.stepDiner(t, t.diner, dt);
      if (t.state === 'dirty') t.dirtyT += dt;
    }
    this.tubKick = Math.max(0, this.tubKick - dt * 3);
    this.tub.suds.position.y = Math.sin(this.tubKick * Math.PI) * 0.15;
    this.tub.suds.rotation.y += dt * (0.3 + this.tubKick * 4);
    for (let i = this.diners.length - 1; i >= 0; i--) {
      const d = this.diners[i];
      if (d.state !== 'leaving') continue;
      if (this.walk(d, dt)) {
        d.c.root.removeFromParent();
        this.diners.splice(i, 1);
      }
    }
  }

  private pickOrder(): ItemKind | null {
    const menu = this.stations.filter((s) => s.isUnlocked && s.recipe.value > 0).map((s) => s.recipe.output);
    return menu.length ? menu[Math.floor(Math.random() * menu.length)] : null;
  }

  private seat(t: Table, order: ItemKind) {
    const c = new Customer(order);
    c.root.position.set(DINING.spawnPoint.x + (Math.random() - 0.5) * 2, 0, DINING.spawnPoint.z);
    // Diners sit on the side of the table facing the central walkway.
    const side = this.seatSide(t);
    c.faceYaw = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    this.scene.add(c.root);
    this.tweens.pop(c.root, 0.3);
    const seat = new THREE.Vector3(t.pos.x + side * 0.85, 0, t.pos.z);
    const d: Diner = {
      c,
      state: 'walking',
      path: [
        new THREE.Vector3(DINING.entrancePoint.x, 0, DINING.entrancePoint.z),
        new THREE.Vector3(DINING.laneX, 0, t.pos.z),
        seat,
      ],
      eatT: 0,
      value: 0,
      happy: false,
    };
    t.state = 'occupied';
    t.diner = d;
    this.diners.push(d);
  }

  private stepDiner(t: Table, d: Diner, dt: number) {
    switch (d.state) {
      case 'walking':
        if (this.walk(d, dt)) {
          d.state = 'waiting';
          d.c.state = 'queued'; // turns to face the table
          d.c.bubble = this.makeBubble(d.c.order);
          // Sitting down next to a mess gets noticed.
          if (this.tables.some((o) => o !== t && o.state === 'dirty')) {
            this.comments?.say(d.c, !this.hasBusboy() && Math.random() < 0.6 ? 'noBusboy' : 'dirty');
          }
        }
        break;
      case 'waiting':
        d.c.step(dt);
        d.c.wait += dt;
        this.placeBubble(d.c);
        this.customers.commentOnWait(d.c, DINING.happyFor, DINING.maxWait);
        if (d.c.wait >= DINING.maxWait) {
          this.comments?.say(d.c, 'walkout', true);
          this.customers.recordOutcome(RATING.walkout);
          this.react(d.c, '💢');
          this.leave(t, d, false);
        }
        break;
      case 'eating':
        d.c.step(dt);
        d.eatT += dt;
        if (d.eatT >= DINING.eatTime) {
          this.react(d.c, d.happy ? '😍' : '🙂');
          if (d.happy && Math.random() < 0.35) this.comments?.say(d.c, 'praise');
          this.leaveCash(t, d.value);
          this.leave(t, d, true);
        }
        break;
    }
  }

  /** Player inside a table's ring: serve, then collect cash, then clear the plate. */
  private interact(t: Table) {
    const d = t.diner;
    if (t.state === 'occupied' && d && d.state === 'waiting') {
      const item = this.stack.take(d.c.order, this.scene);
      if (item) {
        this.serveDiner(t, d, item);
        return;
      }
    }
    if (t.cash.length) {
      const { obj, value } = t.cash.pop()!;
      const head = new THREE.Vector3();
      this.tweens.arc(obj, () => head.copy(this.playerPos).setY(1.6), { duration: 0.22, height: 0.8 }, () => {
        obj.removeFromParent();
        this.economy.add(value);
      });
      return;
    }
    // Pick up the dirty plate: it goes on the stack and must be washed at the dish tub.
    if (t.state === 'dirty' && !this.stack.isFull) {
      const plate = this.takePlate(t);
      if (plate) this.stack.receive(plate, 'plate');
    }
  }

  /** Hand an item to a waiting diner (player or waiter). */
  private serveDiner(t: Table, d: Diner, item: THREE.Object3D) {
    this.scene.attach(item);
    const happy = d.c.wait < DINING.happyFor;
    const upset = 1 - d.c.wait / DINING.maxWait <= 0.25;
    this.customers.recordOutcome(happy ? RATING.happy : upset ? RATING.upset : RATING.meh);
    d.happy = happy;
    d.value = Math.round(this.valueOf(d.c.order) * DINING.priceMul * (happy ? 1 + DINING.happyTip : 1));
    d.state = 'eating';
    d.c.bubble?.remove();
    d.c.bubble = null;
    t.food = item;
    const spot = new THREE.Vector3(t.pos.x + this.seatSide(t) * 0.3, 0.8, t.pos.z);
    this.tweens.arc(item, () => spot, { duration: 0.3, height: 1 });
  }

  /** Waiting diners as requests for the waiter. */
  requests(): TableRequest[] {
    if (!this.unlocked) return [];
    const out: TableRequest[] = [];
    for (const t of this.tables) {
      const d = t.diner;
      if (!d || d.state !== 'waiting') continue;
      out.push({
        order: d.c.order,
        position: new THREE.Vector3(DINING.laneX, 0, t.pos.z + 0.5),
        wait: d.c.wait,
        valid: () => t.diner === d && d.state === 'waiting',
        serve: (obj) => {
          if (t.diner !== d || d.state !== 'waiting') return false;
          this.serveDiner(t, d, obj);
          return true;
        },
      });
    }
    return out;
  }

  private leaveCash(t: Table, value: number) {
    let left = value;
    while (left > 0) {
      const v = Math.min(SHOP.bundleValue, left);
      left -= v;
      const obj = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.08, 0.24), std(0x5cc96b));
      obj.castShadow = true;
      obj.position.set(t.pos.x - this.seatSide(t) * 0.25, 0.82 + t.cash.length * 0.085, t.pos.z + 0.1);
      this.scene.add(obj);
      this.tweens.pop(obj, 0.25);
      t.cash.push({ obj, value: v });
    }
    // The finished food becomes a dirty plate (a carryable item).
    if (t.food) {
      const pos = t.food.position.clone();
      t.food.removeFromParent();
      const plate = createItemMesh('plate');
      plate.position.set(pos.x, 0.8, pos.z);
      this.scene.add(plate);
      t.food = plate;
    }
  }

  private leave(t: Table, d: Diner, ate: boolean) {
    d.c.bubble?.remove();
    d.c.bubble = null;
    d.c.state = 'leaving';
    d.state = 'leaving';
    d.path = [
      new THREE.Vector3(DINING.laneX, 0, t.pos.z),
      new THREE.Vector3(DINING.entrancePoint.x, 0, DINING.entrancePoint.z),
      new THREE.Vector3(DINING.exitPoint.x, 0, DINING.exitPoint.z),
    ];
    t.diner = null;
    t.state = ate ? 'dirty' : 'free';
    t.clearT = 0;
    t.dirtyT = 0;
  }

  /** Follow a diner's path; true when the path is finished. */
  private walk(d: Diner, dt: number): boolean {
    const next = d.path[0];
    if (!next) return true;
    d.c.target.copy(next);
    if (d.c.step(dt)) d.path.shift();
    return d.path.length === 0;
  }

  /** Remove a dirty table's plate (world space) and free the table. Cash stays until collected. */
  private takePlate(t: Table): THREE.Object3D | null {
    if (t.state !== 'dirty' || !t.food) return null;
    const plate = t.food;
    t.food = null;
    t.state = 'free';
    return plate;
  }

  // ---------- Feedback ----------

  /** Problems for the trouble indicators: waiting diners and tables left dirty too long. */
  troubles(): { pos: THREE.Vector3; level: number; icon: string }[] {
    if (!this.unlocked) return [];
    const out: { pos: THREE.Vector3; level: number; icon: string }[] = [];
    for (const t of this.tables) {
      const d = t.diner;
      if (d && d.state === 'waiting') out.push({ pos: d.c.root.position, level: waitLevel(d.c.wait, DINING.happyFor, DINING.maxWait), icon: '🍽️' });
      if (t.state === 'dirty') out.push({ pos: t.pos, level: t.dirtyT > 20 ? 2 : t.dirtyT > 6 ? 1 : 0, icon: '🧽' });
    }
    return out;
  }

  // ---------- Staff hooks (busboy) ----------

  /** Dirty tables as pickup points; the busboy stands on the walkway side. */
  platePickups(): PickupPoint[] {
    return this.tables
      .filter((t) => t.state === 'dirty' && t.food)
      .map((t) => ({
        position: new THREE.Vector3(t.pos.x + this.seatSide(t) * 1.05, 0, t.pos.z + 0.6),
        available: () => (t.state === 'dirty' && t.food ? 1 : 0),
        take: () => this.takePlate(t),
      }));
  }

  /** The dish tub as a drop target (never full). */
  get tubTarget(): DropTarget {
    return {
      position: new THREE.Vector3(DINING.tub.padX, 0, DINING.tub.z),
      room: () => 99,
      fill: () => 0,
      put: (obj) => {
        this.wash(obj);
        return true;
      },
    };
  }

  private wash(obj: THREE.Object3D) {
    this.scene.attach(obj);
    const mouth = new THREE.Vector3(DINING.tub.x, 0.9, DINING.tub.z);
    this.tubKick = 1;
    this.tweens.arc(obj, () => mouth, { duration: 0.3, height: 1, spin: true }, () => {
      this.tweens.add(0.15, (k) => obj.scale.setScalar(Math.max(0.001, 1 - k)), () => obj.removeFromParent());
    });
  }

  /** +1 if the seat is east of the table (table left of the walkway), −1 if west. */
  private seatSide(t: Table): number {
    return t.pos.x < DINING.laneX ? 1 : -1;
  }

  private valueOf(kind: ItemKind): number {
    for (const r of Object.values(RECIPES)) if (r.output === kind) return r.value;
    return 0;
  }

  // ---------- Building ----------

  private buildRoom() {
    const A = DINING.area;
    const w = A.x1 - A.x0;
    const d = A.z1 - A.z0;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 256;
    const g = c.getContext('2d')!;
    for (let i = 0; i < 4; i++) {
      g.fillStyle = ['#d9a066', '#cf9558', '#e0aa72', '#d49b5e'][i];
      g.fillRect(i * 16, 0, 16, 256);
      g.fillStyle = 'rgba(0,0,0,0.08)';
      g.fillRect(i * 16 + 15, 0, 1, 256);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(w / 1.6, d / 4);
    tex.colorSpace = THREE.SRGBColorSpace;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 }));
    floor.position.set((A.x0 + A.x1) / 2, 0.05, (A.z0 + A.z1) / 2);
    floor.receiveShadow = true;
    // A rug under the tables for warmth.
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(w - 2, d - 3.5), std(0xff8fab, 0.9));
    rug.rotation.x = -Math.PI / 2;
    rug.position.set((A.x0 + A.x1) / 2, 0.105, (A.z0 + A.z1) / 2 - 0.4);
    rug.receiveShadow = true;
    this.room.add(floor, rug);
  }

  /** Walls are added to the world (with colliders) only when the room opens. */
  private addRoomWalls() {
    const A = DINING.area;
    const t = 0.5;
    this.world.addWall((A.x0 + A.x1) / 2, A.z0, A.x1 - A.x0 + t, t); // back
    this.world.addWall(A.x1, (A.z0 + A.z1) / 2, t, A.z1 - A.z0); // east
    const { x0, x1 } = DINING.entrance;
    this.world.addWall((A.x0 + x0) / 2, A.z1, x0 - A.x0, t); // front, left of entrance
    this.world.addWall((x1 + A.x1 + t / 2) / 2, A.z1, A.x1 + t / 2 - x1, t); // front, right of entrance
  }

  private buildTable(index: number, x: number, z: number): Table {
    const group = new THREE.Group();
    const wood = std(0xffffff, 0.5);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.08, 24), wood);
    top.position.y = 0.76;
    const cloth = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.66, 0.12, 24, 1, true), std(0xff5a5f, 0.8));
    cloth.position.y = 0.7;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.72, 10), std(0x8a5a35));
    leg.position.y = 0.36;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.32, 0.05, 16), std(0x8a5a35));
    foot.position.y = 0.025;
    group.add(top, cloth, leg, foot);
    for (const sx of [-1, 1]) {
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.42, 14), std(0x9ad0ec, 0.5));
      stool.position.set(sx * 0.95, 0.21, 0);
      group.add(stool);
    }
    group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = o.receiveShadow = true;
    });
    group.position.set(x, 0, z);
    group.visible = false;
    this.room.add(group);

    const ghost = ghostFootprint('', 1.5, 1.5);
    ghost.position.set(x, 0.12, z);
    ghost.visible = false;
    this.room.add(ghost);

    const pos = new THREE.Vector3(x, 0, z);
    const table: Table = { index, pos, state: 'locked', group, ghost, zone: null as unknown as Zone, diner: null, food: null, cash: [], clearT: 0, dirtyT: 0 };
    table.zone = this.zones.add({ center: pos, radius: DINING.tableRadius, interval: 0.2, enabled: false, onStay: () => this.interact(table) });
    return table;
  }

  // ---------- HUD (order bubbles, reactions) ----------

  private makeBubble(order: ItemKind): HTMLDivElement {
    const el = document.createElement('div');
    el.className = 'order-bubble';
    const i = document.createElement('i');
    i.textContent = ITEMS[order].icon;
    el.appendChild(i);
    this.layer.appendChild(el);
    return el;
  }

  private placeBubble(c: Customer) {
    if (!c.bubble || !this.camera) return;
    this.p.copy(c.root.position).setY(1.75).project(this.camera);
    const x = (this.p.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-this.p.y * 0.5 + 0.5) * window.innerHeight;
    c.bubble.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    const left = 1 - Math.min(c.wait / DINING.maxWait, 1);
    c.bubble.style.setProperty('--p', `${(left * 360).toFixed(0)}deg`);
    const mood = c.wait < DINING.happyFor ? 'happy' : left > 0.25 ? 'meh' : 'upset';
    if (c.bubble.dataset.mood !== mood) c.bubble.dataset.mood = mood;
  }

  private react(c: Customer, emoji: string) {
    const el = document.createElement('div');
    el.className = 'reaction';
    el.textContent = emoji;
    this.layer.appendChild(el);
    const pos = c.root.position.clone().setY(1.9);
    this.tweens.add(
      1.1,
      (k) => {
        if (!this.camera) return;
        this.p.copy(pos).project(this.camera);
        const x = (this.p.x * 0.5 + 0.5) * window.innerWidth;
        const y = (-this.p.y * 0.5 + 0.5) * window.innerHeight - k * 40;
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${1 + Math.sin(k * Math.PI) * 0.3})`;
        el.style.opacity = String(1 - Math.max(0, k - 0.6) / 0.4);
      },
      () => el.remove(),
    );
  }
}
