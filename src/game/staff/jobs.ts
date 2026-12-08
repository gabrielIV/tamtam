import type * as THREE from 'three';
import type { ItemKind } from '../../data/items';
import type { Source } from '../Source';
import type { Station } from '../Station';

// A job is what a worker is assigned to do. Jobs are data + adapters, not worker logic,
// so a worker can be reassigned (or a new kind of job added) without changing Worker.

/** Somewhere a worker can pick items up. */
export interface PickupPoint {
  readonly position: THREE.Vector3;
  available(): number;
  take(): THREE.Object3D | null;
}

/** Somewhere a worker can drop items off. */
export interface DropTarget {
  readonly position: THREE.Vector3;
  /** Items it can still accept. */
  room(): number;
  /** 0..1, used to pick the neediest target. */
  fill(): number;
  put(obj: THREE.Object3D): boolean;
}

/** Carry one kind of item from a pickup point to whichever target needs it most. */
export interface RunnerJob {
  kind: 'runner';
  item: ItemKind;
  pickup: PickupPoint;
  /** Re-evaluated every trip, so newly unlocked stations are served automatically. */
  targets: () => DropTarget[];
}

/** Serve the front customer at a counter, fetching their order from a shelf. */
export interface ServerJob {
  kind: 'server';
  shelf: {
    readonly position: THREE.Vector3;
    has(kind: ItemKind): boolean;
    take(kind: ItemKind): THREE.Object3D | null;
    put(obj: THREE.Object3D, kind: ItemKind): boolean;
  };
  /** Where the server stands to hand items over. */
  spot: THREE.Vector3;
  queue: {
    frontOrder(): ItemKind | null;
    serveItem(obj: THREE.Object3D, kind: ItemKind): boolean;
  };
  /** Seconds to hand an item over (what makes a server slower than the player). */
  handover: number;
}

/** Collect from whichever pickup is nearest (several, changing over time), then drop everything off. */
export interface CollectorJob {
  kind: 'collector';
  item: ItemKind;
  pickups: () => PickupPoint[];
  drop: DropTarget;
}

/** A seated diner waiting for an order. */
export interface TableRequest {
  order: ItemKind;
  /** Where to stand to serve. */
  position: THREE.Vector3;
  /** Seconds waited (oldest served first). */
  wait: number;
  /** Still waiting for this order (not served by someone else, not left)? */
  valid(): boolean;
  serve(obj: THREE.Object3D): boolean;
}

/** Serve seated diners, fetching each order from a shelf. */
export interface WaiterJob {
  kind: 'waiter';
  shelf: ServerJob['shelf'];
  requests: () => TableRequest[];
  handover: number;
}

export type Job = RunnerJob | ServerJob | CollectorJob | WaiterJob;

// ---------- Adapters ----------

export function sourcePickup(src: Source): PickupPoint {
  return { position: src.pileCenter, available: () => src.available, take: () => src.harvest() };
}

export function trayPickup(st: Station): PickupPoint {
  return { position: st.collectPoint, available: () => (st.isUnlocked ? st.outputCount : 0), take: () => st.takeOutput() };
}

export function padTarget(st: Station, kind: ItemKind): DropTarget {
  return {
    position: st.padCenter(kind)!,
    room: () => st.pileRoom(kind),
    fill: () => 1 - st.pileRoom(kind) / Math.max(1, st.stats.pileCap),
    put: (obj) => st.addToPile(kind, obj),
  };
}

/** All unlocked stations that take this ingredient on a drop pad. */
export function padsFor(stations: Station[], kind: ItemKind): () => DropTarget[] {
  return () => stations.filter((s) => s.isUnlocked && s.padCenter(kind)).map((s) => padTarget(s, kind));
}
