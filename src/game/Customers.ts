import * as THREE from 'three';
import { ITEMS, type ItemKind } from '../data/items';
import { RECIPES } from '../data/stations';
import type { Comments } from './Comments';
import { RATING, SHOP } from './config';
import type { Economy } from './Economy';
import type { Stack } from './Stack';
import type { Station } from './Station';
import type { Tweens } from './Tweens';
import type { Zones } from './Zones';

const COLORS = [0xffb5c2, 0xa0e7e5, 0xb4f8c8, 0xfbe7a1, 0xcdb4ff, 0xffcf9e];
const std = (color: number, roughness = 0.6) => new THREE.MeshStandardMaterial({ color, roughness });
const dark = std(0x2b2230, 0.3);
const blush = std(0xff8fa3, 0.6);
const G = {
  body: new THREE.SphereGeometry(0.5, 20, 14),
  eye: new THREE.SphereGeometry(0.065, 10, 8),
  cheek: new THREE.SphereGeometry(0.07, 10, 6).scale(1, 0.6, 0.5),
  roundEar: new THREE.SphereGeometry(0.16, 12, 8),
  longEar: new THREE.CapsuleGeometry(0.08, 0.35, 4, 8),
  foot: new THREE.SphereGeometry(0.13, 10, 6).scale(1, 0.6, 1.3),
};

type State = 'arriving' | 'queued' | 'leaving';

export class Customer {
  readonly root = new THREE.Group();
  private readonly body = new THREE.Group();
  state: State = 'arriving';
  readonly target = new THREE.Vector3();
  order: ItemKind;
  wait = 0;
  private phase = Math.random() * 10;
  private hop = 0;
  bubble: HTMLDivElement | null = null;
  /** Yaw to face while waiting (default: the counter, −z). */
  faceYaw = Math.PI;
  /** One-shot triggers already fired for this customer (comments etc.). */
  readonly flags = new Set<string>();

  constructor(order: ItemKind) {
    this.order = order;
    const color = COLORS[Math.floor(Math.random() * COLORS.length)];
    const fur = std(color);
    const torso = new THREE.Mesh(G.body, fur);
    torso.scale.set(1, 0.92, 0.95);
    torso.position.y = 0.55;
    const eyeL = new THREE.Mesh(G.eye, dark);
    const eyeR = new THREE.Mesh(G.eye, dark);
    eyeL.position.set(-0.16, 0.68, 0.43);
    eyeR.position.set(0.16, 0.68, 0.43);
    const chL = new THREE.Mesh(G.cheek, blush);
    const chR = new THREE.Mesh(G.cheek, blush);
    chL.position.set(-0.27, 0.56, 0.4);
    chR.position.set(0.27, 0.56, 0.4);
    const longEars = Math.random() < 0.4;
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(longEars ? G.longEar : G.roundEar, fur);
      ear.position.set(sx * (longEars ? 0.18 : 0.33), longEars ? 1.2 : 0.98, 0);
      ear.rotation.z = longEars ? -sx * 0.15 : 0;
      const foot = new THREE.Mesh(G.foot, fur);
      foot.position.set(sx * 0.2, 0.07, 0.12);
      this.body.add(ear, foot);
    }
    this.body.add(torso, eyeL, eyeR, chL, chR);
    this.body.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
    this.root.add(this.body);
  }

  /** Walk toward target; returns true when arrived. */
  step(dt: number): boolean {
    const p = this.root.position;
    const to = this.target.clone().sub(p).setY(0);
    const dist = to.length();
    const moving = dist > 0.05;
    if (moving) {
      const stepLen = Math.min(dist, SHOP.walkSpeed * dt);
      p.addScaledVector(to.normalize(), stepLen);
      const want = Math.atan2(to.x, to.z);
      let diff = want - this.root.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.root.rotation.y += diff * Math.min(1, dt * 10);
    } else if (this.state === 'queued') {
      // Face the counter (or the table) while waiting.
      let diff = this.faceYaw - this.root.rotation.y;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.root.rotation.y += diff * Math.min(1, dt * 8);
    }
    this.phase += dt * (moving ? 12 : 3);
    this.hop = Math.max(0, this.hop - dt * 2.5);
    const bob = moving ? Math.abs(Math.sin(this.phase)) * 0.15 : Math.sin(this.phase) * 0.015;
    this.body.position.y = bob + Math.sin(this.hop * Math.PI) * 0.6;
    const sq = 1 + (moving ? Math.sin(this.phase * 2) * 0.05 : Math.sin(this.phase) * 0.02);
    this.body.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    return !moving;
  }

  celebrate() {
    this.hop = 1;
  }
}

/**
 * Arrival, queue, ordering, patience and payment.
 * Only the customer at the front shows an order and spends patience, so a long queue never
 * punishes the player twice. Customers who wait too long leave without paying; nothing else.
 */
export class Customers {
  private queue: Customer[] = [];
  private leaving: Customer[] = [];
  private spawnTimer = SHOP.spawnEvery - 1;
  private readonly p = new THREE.Vector3();
  private camera: THREE.Camera | null = null;
  /** Optional feedback hooks, wired in main. */
  comments: Comments | null = null;
  inStock: (kind: ItemKind) => boolean = () => true;
  private history: number[] = [...RATING.seed];
  private readonly ratingEl = document.getElementById('rating-value');

  constructor(
    private readonly scene: THREE.Scene,
    private readonly tweens: Tweens,
    private readonly stack: Stack,
    private readonly economy: Economy,
    private readonly stations: Station[],
    private readonly layer: HTMLElement,
    zones: Zones,
  ) {
    zones.add({
      center: new THREE.Vector3(SHOP.serveZone.x, 0, SHOP.serveZone.z),
      radius: SHOP.serveZone.radius,
      interval: 0.2,
      onStay: () => this.serve(),
    });
  }

  /** Shop star rating, 1–5: mean of the last RATING.window outcomes. */
  get rating(): number {
    return this.history.reduce((a, b) => a + b, 0) / this.history.length;
  }

  /** Better rating → customers arrive more often. Upside only: never fewer than at 1 star. */
  get spawnInterval(): number {
    const k = (this.rating - 1) / 4;
    return SHOP.spawnEvery * (RATING.spawnMulAt1 + (RATING.spawnMulAt5 - RATING.spawnMulAt1) * k);
  }

  get ratingHistory(): number[] {
    return [...this.history];
  }

  restoreRating(history: number[]) {
    if (!history.length) return;
    this.history = history.slice(-RATING.window);
    if (this.ratingEl) this.ratingEl.textContent = this.rating.toFixed(1);
  }

  /** Record an outcome from any section (counter or dining). */
  recordOutcome(stars: number) {
    this.record(stars);
  }

  private record(stars: number) {
    this.history.push(stars);
    if (this.history.length > RATING.window) this.history.shift();
    if (this.ratingEl) this.ratingEl.textContent = this.rating.toFixed(1);
    const box = this.ratingEl?.parentElement;
    if (box) {
      box.classList.remove('bump');
      void box.offsetWidth;
      box.classList.add('bump');
    }
  }

  update(dt: number, camera: THREE.Camera) {
    this.camera = camera;
    this.spawnTimer += dt;
    if (this.spawnTimer >= this.spawnInterval && this.queue.length < SHOP.maxQueue) {
      const order = this.pickOrder();
      if (order) {
        this.spawnTimer = 0;
        this.spawn(order);
      }
    }

    this.queue.forEach((c, i) => {
      c.target.set(SHOP.queueStart.x, 0, SHOP.queueStart.z + i * SHOP.queueGap);
      const arrived = c.step(dt);
      if (arrived && c.state === 'arriving') c.state = 'queued';
    });

    const front = this.queue[0];
    if (front && front.state === 'queued') {
      front.wait += dt;
      if (!front.bubble) front.bubble = this.makeBubble(front.order);
      this.commentOnWait(front, SHOP.happyFor, SHOP.maxWait);
      if (front.wait >= SHOP.maxWait) {
        this.comments?.say(front, 'walkout', true);
        this.record(RATING.walkout);
        this.react(front, '💢');
        this.dismiss(front);
      }
    }
    for (const c of this.queue) if (c.bubble) this.placeBubble(c, camera);

    for (let i = this.leaving.length - 1; i >= 0; i--) {
      const c = this.leaving[i];
      if (c.step(dt)) {
        c.root.removeFromParent();
        this.leaving.splice(i, 1);
      }
    }
  }

  private pickOrder(): ItemKind | null {
    const menu = this.stations
      .filter((s) => s.isUnlocked && s.recipe.value > 0)
      .map((s) => s.recipe.output);
    if (menu.length === 0) return null;
    return menu[Math.floor(Math.random() * menu.length)];
  }

  private spawn(order: ItemKind) {
    const c = new Customer(order);
    c.root.position.set(SHOP.spawnPoint.x + (Math.random() - 0.5) * 2, 0, SHOP.spawnPoint.z);
    this.scene.add(c.root);
    this.tweens.pop(c.root, 0.3);
    this.queue.push(c);
  }

  /** Fire slow / out-of-stock / angry comments as a waiting customer's patience runs down. */
  commentOnWait(c: Customer, happyFor: number, maxWait: number) {
    if (!this.comments) return;
    if (c.wait >= happyFor && !c.flags.has('slow')) {
      c.flags.add('slow');
      this.comments.say(c, this.inStock(c.order) ? 'slow' : 'outOfStock');
    }
    if (1 - c.wait / maxWait <= 0.25 && !c.flags.has('angry')) {
      c.flags.add('angry');
      this.comments.say(c, 'angry', true);
    }
  }

  /** Problems for the trouble indicators: the front customer, graded 1 (waiting) to 3 (about to leave). */
  troubles(): { pos: THREE.Vector3; level: number; icon: string }[] {
    const c = this.queue[0];
    if (!c || c.state !== 'queued' || !c.bubble) return [];
    return [{ pos: c.root.position, level: waitLevel(c.wait, SHOP.happyFor, SHOP.maxWait), icon: '🛎️' }];
  }

  /** What the customer at the front wants, if they are ready to be served. */
  frontOrder(): ItemKind | null {
    const c = this.queue[0];
    return c && c.state === 'queued' && c.bubble ? c.order : null;
  }

  /** Player at the counter: serve the front customer from the stack. */
  private serve() {
    const order = this.frontOrder();
    if (!order) return;
    const item = this.stack.take(order, this.scene);
    if (item) this.serveItem(item, order);
  }

  /**
   * Hand a world-space item to the front customer (player or server). Returns false, and
   * leaves the item alone, if nobody is waiting for that kind.
   */
  serveItem(item: THREE.Object3D, kind: ItemKind): boolean {
    const c = this.queue[0];
    if (!c || c.state !== 'queued' || !c.bubble || c.order !== kind) return false;
    this.scene.attach(item);

    const happy = c.wait < SHOP.happyFor;
    const upset = 1 - c.wait / SHOP.maxWait <= 0.25;
    this.record(happy ? RATING.happy : upset ? RATING.upset : RATING.meh);
    const base = this.valueOf(c.order);
    const amount = Math.round(base * (happy ? 1 + SHOP.happyTip : 1));
    const head = c.root.position.clone().setY(1.3);
    this.dismiss(c); // leaves the queue now so the next customer steps up immediately
    this.tweens.arc(item, () => head, { duration: 0.3, height: 1.2 }, () => {
      item.removeFromParent();
      c.celebrate();
      this.react(c, happy ? '😍' : upset ? '😒' : '🙂');
      if (happy && Math.random() < 0.35) this.comments?.say(c, 'praise');
      this.economy.pay(amount, new THREE.Vector3(SHOP.serveZone.x + 1.4, 0, SHOP.serveZone.z + 1.4));
    });
    return true;
  }

  private valueOf(kind: ItemKind): number {
    for (const r of Object.values(RECIPES)) if (r.output === kind) return r.value;
    return 0;
  }

  private dismiss(c: Customer) {
    const i = this.queue.indexOf(c);
    if (i >= 0) this.queue.splice(i, 1);
    c.bubble?.remove();
    c.bubble = null;
    c.state = 'leaving';
    c.target.set(SHOP.exitPoint.x, 0, SHOP.exitPoint.z);
    this.leaving.push(c);
  }

  private makeBubble(order: ItemKind): HTMLDivElement {
    const el = document.createElement('div');
    el.className = 'order-bubble';
    el.innerHTML = `<i>${ITEMS[order].icon}</i>`;
    this.layer.appendChild(el);
    return el;
  }

  private placeBubble(c: Customer, camera: THREE.Camera) {
    const el = c.bubble!;
    this.p.copy(c.root.position).setY(1.75).project(camera);
    const x = (this.p.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-this.p.y * 0.5 + 0.5) * window.innerHeight;
    el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
    const left = 1 - Math.min(c.wait / SHOP.maxWait, 1);
    el.style.setProperty('--p', `${(left * 360).toFixed(0)}deg`);
    const mood = c.wait < SHOP.happyFor ? 'happy' : left > 0.25 ? 'meh' : 'upset';
    if (el.dataset.mood !== mood) el.dataset.mood = mood;
  }

  /** Floating emoji above a customer. */
  private react(c: Customer, emoji: string) {
    const el = document.createElement('div');
    el.className = 'reaction';
    el.textContent = emoji;
    this.layer.appendChild(el);
    const pos = c.root.position.clone().setY(1.9);
    let age = 0;
    this.tweens.add(
      1.1,
      (k) => {
        age = k;
        // Re-project each frame: the camera keeps moving.
        if (!this.camera) return;
        this.p.copy(pos).project(this.camera);
        const x = (this.p.x * 0.5 + 0.5) * window.innerWidth;
        const y = (-this.p.y * 0.5 + 0.5) * window.innerHeight - age * 40;
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${1 + Math.sin(k * Math.PI) * 0.3})`;
        el.style.opacity = String(1 - Math.max(0, k - 0.6) / 0.4);
      },
      () => el.remove(),
    );
  }
}

/** 1 = waiting, 2 = getting angry, 3 = about to walk out. */
export function waitLevel(wait: number, happyFor: number, maxWait: number): number {
  if (wait < happyFor) return 1;
  return 1 - wait / maxWait > 0.25 ? 2 : 3;
}
