import * as THREE from 'three';
import { ITEMS } from '../../data/items';
import type { RoleDef } from '../../data/staff';
import { nameTag } from '../Signs';
import type { Tweens } from '../Tweens';
import type { ItemKind } from '../../data/items';
import type { CollectorJob, DropTarget, Job, PickupPoint, RunnerJob, ServerJob, TableRequest, WaiterJob } from './jobs';
import { buildWorker } from './looks';
import { planPath } from './nav';

/**
 * A condition affecting a worker. Multipliers stack multiplicatively; any modifier with
 * canWork=false pauses the worker. Future: tiredness, sickness, morale, boosts.
 */
export interface Modifier {
  id: string;
  label: string;
  speedMul?: number;
  carryMul?: number;
  canWork?: boolean;
  /** Seconds until it wears off; omit for permanent. */
  remaining?: number;
}

type State =
  | 'idle' | 'toPickup' | 'loading' | 'toTarget' | 'unloading' // runner
  | 'waiting' | 'toShelf' | 'toSpot' | 'handing' | 'returning'; // server

/**
 * One member of staff.
 *  - Identity: name + role (fixed).
 *  - Stats: speed and carry levels (bought upgrades) combined with modifiers.
 *  - Assignment: a Job, replaceable at runtime via assign().
 *  - Behaviour: a small state machine that runs the current job.
 */
export class Worker {
  readonly root = new THREE.Group();
  speedLevel = 0;
  carryLevel = 0;
  readonly modifiers: Modifier[] = [];

  private readonly body: THREE.Group;
  private readonly carryAnchor: THREE.Group;
  private readonly tag: THREE.Mesh;
  private carried: THREE.Object3D[] = [];
  private carriedKinds: ItemKind[] = [];
  /** Server: the order being fetched. */
  private wanted: ItemKind | null = null;
  /** Collector: the pickup currently heading for. */
  private pickupAt: PickupPoint | null = null;
  /** Waiter: the table request being served. */
  private request: TableRequest | null = null;
  private job: Job | null = null;
  private target: DropTarget | null = null;
  private state: State = 'idle';
  private path: THREE.Vector3[] = [];
  private timer = 0;
  private phase = Math.random() * 6;

  constructor(
    readonly name: string,
    readonly role: RoleDef,
    private readonly scene: THREE.Scene,
    private readonly tweens: Tweens,
    spawn: THREE.Vector3,
  ) {
    const built = buildWorker(role);
    this.body = built.body;
    this.carryAnchor = built.carryAnchor;
    this.root.add(this.body);
    this.root.position.copy(spawn);
    scene.add(this.root);
    tweens.pop(this.root, 0.45);

    this.tag = nameTag(`${role.icon} ${name}`);
    scene.add(this.tag);
  }

  // ---------- Stats ----------

  get speed(): number {
    return this.role.speed[this.speedLevel] * this.mul('speedMul');
  }

  get carry(): number {
    return Math.max(1, Math.round(this.role.carry[this.carryLevel] * this.mul('carryMul')));
  }

  get canWork(): boolean {
    return this.modifiers.every((m) => m.canWork !== false);
  }

  addModifier(m: Modifier) {
    this.removeModifier(m.id);
    this.modifiers.push(m);
  }

  removeModifier(id: string) {
    const i = this.modifiers.findIndex((m) => m.id === id);
    if (i >= 0) this.modifiers.splice(i, 1);
  }

  private mul(key: 'speedMul' | 'carryMul'): number {
    return this.modifiers.reduce((acc, m) => acc * (m[key] ?? 1), 1);
  }

  // ---------- Assignment ----------

  assign(job: Job | null) {
    this.job = job;
    this.target = null;
    this.wanted = null;
    if (!job) {
      this.state = 'idle';
    } else if (job.kind === 'runner') {
      this.state = 'toPickup';
      this.path = planPath(this.root.position, job.pickup.position);
    } else if (job.kind === 'collector') {
      this.state = 'idle';
    } else if (job.kind === 'waiter') {
      this.state = 'waiting';
    } else {
      this.state = 'toSpot';
      this.path = planPath(this.root.position, job.spot);
    }
  }

  get assignment(): Job | null {
    return this.job;
  }

  // ---------- Behaviour ----------

  update(dt: number, camera: THREE.Camera) {
    for (let i = this.modifiers.length - 1; i >= 0; i--) {
      const m = this.modifiers[i];
      if (m.remaining === undefined) continue;
      m.remaining -= dt;
      if (m.remaining <= 0) this.modifiers.splice(i, 1);
    }

    const working = this.canWork && this.job !== null;
    const moving = working ? this.walk(dt) : false;
    this.animate(dt, moving);
    this.tag.position.copy(this.root.position).setY(this.carryAnchor.position.y + 0.7 + this.carriedHeight());
    this.tag.quaternion.copy(camera.quaternion);
    if (!working) return;

    this.timer += dt;
    const job = this.job!;
    if (job.kind === 'runner') this.runnerStep(job, moving);
    else if (job.kind === 'collector') this.collectorStep(job, moving);
    else if (job.kind === 'waiter') this.waiterStep(job, moving);
    else this.serverStep(job as ServerJob, moving);
  }

  // ---------- Waiter: longest-waiting diner whose order is on the shelf ----------

  private waiterStep(job: WaiterJob, moving: boolean) {
    switch (this.state) {
      case 'waiting': {
        if (this.timer < 0.3) break;
        this.timer = 0;
        const reqs = job.requests().filter((r) => job.shelf.has(r.order));
        if (!reqs.length) break;
        reqs.sort((a, b) => b.wait - a.wait);
        this.request = reqs[0];
        this.path = planPath(this.root.position, job.shelf.position);
        this.enter('toShelf');
        break;
      }
      case 'toShelf': {
        if (moving) break;
        const r = this.request;
        const obj = r && r.valid() && this.carried.length === 0 ? job.shelf.take(r.order) : null;
        if (obj && r) {
          this.pickUp(obj, r.order);
          this.path = planPath(this.root.position, r.position);
          this.enter('toSpot');
        } else {
          this.request = null;
          this.enter('waiting');
        }
        break;
      }
      case 'toSpot':
        if (!moving) this.enter('handing');
        break;
      case 'handing': {
        if (this.timer < job.handover) break;
        const r = this.request;
        const obj = this.carried[0];
        if (obj && r && r.valid() && r.serve(obj)) {
          this.carried.length = 0;
          this.carriedKinds.length = 0;
          this.request = null;
          this.enter('waiting');
        } else {
          // Someone else served them, or they left: put the item back.
          this.request = null;
          this.path = planPath(this.root.position, job.shelf.position);
          this.enter('returning');
        }
        break;
      }
      case 'returning':
        if (moving) break;
        if (this.carried.length && job.shelf.put(this.carried[0], this.carriedKinds[0])) {
          this.carried.length = 0;
          this.carriedKinds.length = 0;
        }
        this.enter('waiting');
        break;
      default:
        this.enter('waiting');
    }
  }

  // ---------- Collector: nearest pickup(s) until full → drop everything ----------

  private collectorStep(job: CollectorJob, moving: boolean) {
    switch (this.state) {
      case 'idle':
        if (this.timer < 0.3) break;
        this.timer = 0;
        if (!this.nextPickup(job) && this.carried.length > 0) this.headToDrop(job);
        break;
      case 'toPickup':
        if (moving) break;
        if (this.pickupAt && this.pickupAt.available() > 0) {
          const obj = this.pickupAt.take();
          if (obj) this.pickUp(obj, job.item);
        }
        this.pickupAt = null;
        // Keep collecting while there is room and more to collect; otherwise go and drop off.
        if (this.carried.length >= this.carry || !this.nextPickup(job)) {
          if (this.carried.length > 0) this.headToDrop(job);
          else this.enter('idle');
        }
        break;
      case 'toTarget':
        if (!moving) this.enter('unloading');
        break;
      case 'unloading': {
        if (this.timer < 0.15) break;
        this.timer = 0;
        const top = this.carried[this.carried.length - 1];
        if (top && job.drop.put(top)) this.dropTop();
        if (this.carried.length === 0) this.enter('idle');
        break;
      }
      default:
        this.enter('idle');
    }
  }

  /** Head for the nearest pickup with something available. Returns false if there is none. */
  private nextPickup(job: CollectorJob): boolean {
    const here = this.root.position;
    const options = job.pickups().filter((p) => p.available() > 0);
    if (!options.length) return false;
    options.sort((a, b) => a.position.distanceToSquared(here) - b.position.distanceToSquared(here));
    this.pickupAt = options[0];
    this.path = planPath(here, this.pickupAt.position);
    this.enter('toPickup');
    return true;
  }

  private headToDrop(job: CollectorJob) {
    this.path = planPath(this.root.position, job.drop.position);
    this.enter('toTarget');
  }

  // ---------- Runner: pickup → neediest drop target ----------

  private runnerStep(job: RunnerJob, moving: boolean) {
    switch (this.state) {
      case 'toPickup':
        if (!moving) this.enter('loading');
        break;

      case 'loading':
        if (this.timer < 0.25) break;
        this.timer = 0;
        if (this.carried.length < this.carry) {
          const obj = job.pickup.take();
          if (obj) this.pickUp(obj, job.item);
        }
        // Go when full, or when holding something and nothing more is coming right now.
        if (this.carried.length >= this.carry || (this.carried.length > 0 && job.pickup.available() === 0)) {
          this.chooseTarget();
        }
        break;

      case 'toTarget':
        if (!moving) this.enter('unloading');
        break;

      case 'unloading': {
        if (this.timer < 0.2) break;
        this.timer = 0;
        const top = this.carried[this.carried.length - 1];
        if (top && this.target && this.target.room() > 0 && this.target.put(top)) this.dropTop();
        if (this.carried.length === 0) {
          this.state = 'toPickup';
          this.path = planPath(this.root.position, job.pickup.position);
        } else if (!this.target || this.target.room() <= 0) {
          this.chooseTarget(); // this one filled up: try the next neediest
        }
        break;
      }

      case 'idle':
        // Waiting for any target to have room.
        if (this.timer >= 0.5) {
          this.timer = 0;
          this.chooseTarget();
        }
        break;
    }
  }

  // ---------- Server: front order → fetch from shelf → hand over ----------

  private serverStep(job: ServerJob, moving: boolean) {
    switch (this.state) {
      case 'waiting': {
        if (this.timer < 0.3) break;
        this.timer = 0;
        const order = job.queue.frontOrder();
        if (order && job.shelf.has(order)) {
          this.wanted = order;
          this.path = planPath(this.root.position, job.shelf.position);
          this.enter('toShelf');
        }
        break;
      }
      case 'toShelf':
        if (moving) break;
        if (this.wanted && this.carried.length === 0) {
          const obj = job.shelf.take(this.wanted);
          if (obj) this.pickUp(obj, this.wanted);
        }
        this.path = planPath(this.root.position, job.spot);
        this.enter('toSpot');
        break;
      case 'toSpot':
        if (!moving) this.enter(this.carried.length ? 'handing' : 'waiting');
        break;
      case 'handing': {
        if (this.timer < job.handover) break;
        const kind = this.carriedKinds[0];
        const obj = this.carried[0];
        if (!obj) {
          this.enter('waiting');
        } else if (job.queue.serveItem(obj, kind)) {
          this.carried.length = 0;
          this.carriedKinds.length = 0;
          this.wanted = null;
          this.enter('waiting');
        } else if (job.queue.frontOrder() !== kind) {
          // Order changed (served by the player, or the customer left): put it back.
          this.path = planPath(this.root.position, job.shelf.position);
          this.enter('returning');
        }
        break;
      }
      case 'returning':
        if (moving) break;
        if (this.carried.length && job.shelf.put(this.carried[0], this.carriedKinds[0])) {
          this.carried.length = 0;
          this.carriedKinds.length = 0;
        }
        this.wanted = null;
        this.path = planPath(this.root.position, job.spot);
        this.enter('toSpot');
        break;
      default:
        this.enter('waiting');
    }
  }

  dispose() {
    this.scene.remove(this.root, this.tag);
  }

  private enter(state: State) {
    this.state = state;
    this.timer = 0;
  }

  /** Neediest target with room (lowest fill). Idles if none. */
  private chooseTarget() {
    const options = (this.job as RunnerJob).targets().filter((t) => t.room() > 0);
    if (options.length === 0) {
      this.target = null;
      this.enter('idle');
      return;
    }
    options.sort((a, b) => a.fill() - b.fill());
    this.target = options[0];
    this.path = planPath(this.root.position, this.target.position);
    this.enter('toTarget');
  }

  private carriedHeight() {
    return this.carriedKinds.reduce((h, k) => h + ITEMS[k].stackHeight, 0);
  }

  private dropTop() {
    this.carried.pop();
    this.carriedKinds.pop();
  }

  private pickUp(obj: THREE.Object3D, kind: ItemKind) {
    const y = this.carriedHeight();
    this.carried.push(obj);
    this.carriedKinds.push(kind);
    const world = new THREE.Vector3();
    this.tweens.arc(obj, () => this.carryAnchor.localToWorld(world.set(0, y, 0)), { duration: 0.25, height: 0.8 }, () => {
      this.carryAnchor.attach(obj);
      obj.position.set(0, y, 0);
      obj.rotation.set(0, 0, 0);
    });
  }

  /** Follow the current path; returns true while moving. */
  private walk(dt: number): boolean {
    const next = this.path[0];
    if (!next) return false;
    const to = next.clone().sub(this.root.position).setY(0);
    const d = to.length();
    if (d < 0.08) {
      this.path.shift();
      return this.path.length > 0;
    }
    this.root.position.addScaledVector(to.normalize(), Math.min(d, this.speed * dt));
    const want = Math.atan2(to.x, to.z);
    let diff = want - this.root.rotation.y;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    this.root.rotation.y += diff * Math.min(1, dt * 10);
    return true;
  }

  private animate(dt: number, moving: boolean) {
    this.phase += dt * (moving ? 12 : 3);
    this.body.position.y = moving ? Math.abs(Math.sin(this.phase)) * 0.12 : Math.sin(this.phase) * 0.01;
    this.body.rotation.z = moving ? Math.sin(this.phase) * 0.08 : 0;
    this.carryAnchor.rotation.z = moving ? Math.sin(this.phase + 1) * 0.06 : 0;
  }
}
