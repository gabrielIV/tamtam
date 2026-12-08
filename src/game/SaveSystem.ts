import type * as THREE from 'three';
import type { ItemKind } from '../data/items';
import type { RoleId } from '../data/staff';
import type { Customers } from './Customers';
import type { Dining } from './Dining';
import type { Economy } from './Economy';
import { createItemMesh } from './Items';
import type { Player } from './Player';
import type { PassShelf } from './PassShelf';
import type { Progression } from './Progression';
import type { Stack } from './Stack';
import type { Station, StationSave } from './Station';
import type { Staff } from './staff/Staff';

const KEY = 'tamu-tamu-save';
const VERSION = 1;
const AUTOSAVE_EVERY = 5; // seconds

/**
 * Versioned save in localStorage. Saves what the player built and earned; transient things
 * (customers in the queue, items in flight, garden piles, what staff are carrying) are not saved.
 * Storage can be missing or throw (private mode, sandboxed frames): the game runs fine without it.
 */
interface SaveV1 {
  v: 1;
  savedAt: number;
  cash: number;
  pile: number;
  rating: number[];
  chef: { capacityLevel: number; speedLevel: number; passLevel?: number };
  stations: StationSave[];
  stack: ItemKind[];
  staff: { role: RoleId; name: string; speedLevel: number; carryLevel: number }[];
  player: { x: number; z: number };
  /** Added with the server; optional so older v1 saves still load. */
  pass?: ItemKind[];
  /** Added with the dining room. */
  dining?: { unlocked: boolean; tables: number };
}

interface Systems {
  scene: THREE.Scene;
  economy: Economy;
  customers: Customers;
  progression: Progression;
  stations: Station[];
  stack: Stack;
  staff: Staff;
  player: Player;
  pass: PassShelf;
  dining: Dining;
}

export class SaveSystem {
  private timer = 0;
  private disabled = false;

  constructor(private readonly s: Systems) {
    const save = () => this.save();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') save();
    });
    window.addEventListener('pagehide', save);
  }

  update(dt: number) {
    this.timer += dt;
    if (this.timer >= AUTOSAVE_EVERY) {
      this.timer = 0;
      this.save();
    }
  }

  /** Load a save if there is one. Returns true if something was restored. */
  load(): boolean {
    let data: SaveV1 | null = null;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) data = JSON.parse(raw);
    } catch {
      return false;
    }
    if (!data || data.v !== VERSION) return false;
    const { economy, customers, progression, stations, stack, staff, player, scene, pass, dining } = this.s;

    // Order matters: stations before progression (which places the next unlock pad from them).
    for (const st of data.stations) stations.find((x) => x.def.id === st.id)?.restore(st);
    progression.restore(data.chef);
    for (const w of data.staff) staff.restore(w);
    if (data.dining?.unlocked) dining.unlock(data.dining.tables);
    player.position.set(data.player.x, 0, data.player.z);
    for (const kind of data.stack.slice(0, stack.capacity)) {
      const obj = createItemMesh(kind);
      obj.position.copy(player.position).setY(0.5);
      scene.add(obj);
      stack.receive(obj, kind);
    }
    pass.restore(data.pass ?? []);
    economy.restore(data.cash, data.pile);
    customers.restoreRating(data.rating);
    return true;
  }

  save() {
    if (this.disabled) return;
    const { economy, customers, progression, stations, stack, staff, player, pass, dining } = this.s;
    const data: SaveV1 = {
      v: VERSION,
      savedAt: Date.now(),
      cash: economy.cash,
      pile: economy.pileTotal,
      rating: customers.ratingHistory,
      chef: progression.state,
      stations: stations.map((st) => st.snapshot()),
      stack: stack.kinds,
      staff: staff.snapshot(),
      player: { x: player.position.x, z: player.position.z },
      pass: pass.kinds,
      dining: { unlocked: dining.unlocked, tables: dining.tablesOwned },
    };
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch {
      // Storage unavailable: keep playing without saves.
    }
  }

  /** Wipe the save and reload into a fresh shop. */
  reset() {
    this.disabled = true;
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    location.reload();
  }
}
