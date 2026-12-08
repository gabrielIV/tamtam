import * as THREE from 'three';
import { ROLES, STAFF_NAMES, STAFF_SPAWN, staffUpgradeCost, type RoleDef, type RoleId } from '../../data/staff';
import type { Source } from '../Source';
import type { Station } from '../Station';
import type { Tweens } from '../Tweens';
import { padsFor, sourcePickup, trayPickup, type DropTarget, type Job, type PickupPoint, type ServerJob, type TableRequest } from './jobs';
import { Worker } from './Worker';

/**
 * The staff roster: hiring, default assignments, upgrades, and the per-frame update.
 * Assignment is separate from the role: defaultJob(role) gives today's behaviour, and
 * assign(worker, job) is the hook for letting the player move staff between positions later.
 */
export class Staff {
  readonly workers: Worker[] = [];
  private readonly hireListeners: Array<(w: Worker) => void> = [];
  private readonly usedNames = new Set<string>();

  constructor(
    private readonly scene: THREE.Scene,
    private readonly tweens: Tweens,
    private readonly stations: Station[],
    private readonly sources: Source[],
    /** Counter wiring for the server role. */
    private readonly counter: { shelf: ServerJob['shelf']; queue: ServerJob['queue']; spot: THREE.Vector3 },
    /** Dining wiring for the busboy (late-bound: the dining room is built after staff). */
    private readonly dining: { open: () => boolean; plates: () => PickupPoint[]; tub: () => DropTarget; requests: () => TableRequest[] },
  ) {}

  onHire(fn: (w: Worker) => void) {
    this.hireListeners.push(fn);
  }

  /** Roles the player can hire now: relevant station unlocked, and not already on staff. */
  hireable(): RoleDef[] {
    return ROLES.filter((r) => !this.has(r.id) && this.isOpen(r.requires));
  }

  private isOpen(requires: string | null): boolean {
    if (requires === null) return true;
    if (requires === 'dining') return this.dining.open();
    return this.station(requires).isUnlocked;
  }

  has(role: RoleId) {
    return this.workers.some((w) => w.role.id === role);
  }

  hire(roleId: RoleId): Worker {
    const w = this.add(roleId, this.pickName());
    for (const fn of this.hireListeners) fn(w);
    return w;
  }

  /** Recreate a saved worker (no welcome card). */
  restore(s: { role: RoleId; name: string; speedLevel: number; carryLevel: number }) {
    if (this.has(s.role) || !ROLES.some((r) => r.id === s.role)) return;
    this.usedNames.add(s.name);
    const w = this.add(s.role, s.name);
    w.speedLevel = Math.min(s.speedLevel, w.role.speed.length - 1);
    w.carryLevel = Math.min(s.carryLevel, w.role.carry.length - 1);
  }

  snapshot() {
    return this.workers.map((w) => ({ role: w.role.id, name: w.name, speedLevel: w.speedLevel, carryLevel: w.carryLevel }));
  }

  private add(roleId: RoleId, name: string): Worker {
    const role = ROLES.find((r) => r.id === roleId)!;
    const w = new Worker(name, role, this.scene, this.tweens, new THREE.Vector3(STAFF_SPAWN.x, 0, STAFF_SPAWN.z));
    w.assign(this.defaultJob(role));
    this.workers.push(w);
    return w;
  }

  defaultJob(role: RoleDef): Job {
    const from = role.from;
    if (from.kind === 'diners') {
      return { kind: 'waiter', shelf: this.counter.shelf, requests: () => this.dining.requests(), handover: 0.6 };
    }
    if (from.kind === 'tables') {
      return { kind: 'collector', item: role.item, pickups: () => this.dining.plates(), drop: this.dining.tub() };
    }
    if (from.kind === 'pass') {
      // Handover time shrinks a little with speed upgrades via walk speed; base 0.6 s keeps it slower than the player.
      return { kind: 'server', shelf: this.counter.shelf, queue: this.counter.queue, spot: this.counter.spot, handover: 0.6 };
    }
    const pickup =
      from.kind === 'source'
        ? sourcePickup(this.sources.find((s) => s.def.kind === from.source)!)
        : trayPickup(this.station(from.station));
    return { kind: 'runner', item: role.item, pickup, targets: padsFor(this.stations, role.item) };
  }

  /** Hook for future reassignment UI. */
  assign(worker: Worker, job: Job | null) {
    worker.assign(job);
  }

  // ---------- Upgrades ----------

  nextSpeedCost(w: Worker): number | null {
    return w.speedLevel + 1 < w.role.speed.length ? staffUpgradeCost(w.role, w.speedLevel + 1) : null;
  }

  nextCarryCost(w: Worker): number | null {
    return w.carryLevel + 1 < w.role.carry.length ? staffUpgradeCost(w.role, w.carryLevel + 1) : null;
  }

  update(dt: number, camera: THREE.Camera) {
    for (const w of this.workers) w.update(dt, camera);
  }

  private pickName(): string {
    const free = STAFF_NAMES.filter((n) => !this.usedNames.has(n));
    const name = free.length ? free[Math.floor(Math.random() * free.length)] : `Helper ${this.workers.length + 1}`;
    this.usedNames.add(name);
    return name;
  }

  private station(id: string): Station {
    return this.stations.find((s) => s.def.id === id)!;
  }
}
