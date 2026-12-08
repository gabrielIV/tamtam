import * as THREE from 'three';
import { ITEMS } from '../data/items';
import { CAPACITY_LEVELS, PASS_LEVELS, SPEED_LEVELS, UNLOCK_SEQUENCE } from '../data/progression';
import type { RoleId } from '../data/staff';
import { DEV } from './config';
import type { Economy } from './Economy';
import { PricePad } from './PricePad';
import type { PassShelf } from './PassShelf';
import type { Player } from './Player';
import type { Stack } from './Stack';
import { LAYOUT, type Station } from './Station';
import type { Tweens } from './Tweens';
import type { Staff } from './staff/Staff';
import type { Zones } from './Zones';

/** One row in the upgrade menu. */
const MACHINE_NAMES: Record<string, string> = { juicer: 'Juicer', blender: 'Blender', mixer: 'Dough mixer', oven: 'Oven' };

export interface UpgradeOption {
  id: string;
  group: 'Chef' | 'Kitchen' | 'Staff';
  icon: string;
  name: string;
  level: number;
  maxLevel: number;
  effect: string;
  /** null when maxed. */
  cost: number | null;
  /** Button verb when not a plain upgrade (e.g. "Hire"). */
  verb?: string;
  /** Rows sharing a card id render together as one card (one per worker). */
  card?: { id: string; title: string; subtitle: string };
  /** Short stat label inside a card (e.g. "Speed"). */
  stat?: string;
}

/**
 * Everything the player buys.
 * - Unlocks live in the world: one "next goal" price pad at a time, in front of the grey
 *   footprint where the new equipment will appear (or on the garden path for helpers).
 * - Upgrades (chef capacity and speed, each station's level, hiring and training staff) live in the upgrade menu:
 *   options() lists them, buy(id) applies one. Owns no prices: all costs come from data/.
 */
export class Progression {
  private step = 0;
  private nextPad: PricePad | null = null;
  private capacityLevel = 0;
  private speedLevel = 0;
  private readonly listeners: Array<() => void> = [];

  constructor(
    private readonly scene: THREE.Scene,
    private readonly tweens: Tweens,
    private readonly economy: Economy,
    private readonly zones: Zones,
    private readonly player: Player,
    private readonly stack: Stack,
    private readonly stations: Station[],
    private readonly staff: Staff,
    private readonly pass: PassShelf,
  ) {
    if (DEV.unlockAllStations) for (const st of stations) if (!st.isUnlocked) st.setUnlocked(true);
    this.placeNextUnlock();
  }

  /** Called whenever the set of options or their levels change (unlocks, purchases). */
  onChange(fn: () => void) {
    this.listeners.push(fn);
  }

  private changed() {
    for (const fn of this.listeners) fn();
  }

  // ---------- Save / load ----------

  get state() {
    return { capacityLevel: this.capacityLevel, speedLevel: this.speedLevel, passLevel: this.pass.level };
  }

  /** Apply saved chef levels and re-place the next unlock pad (stations must be restored first). */
  restore(s: { capacityLevel: number; speedLevel: number; passLevel?: number }) {
    this.pass.setLevel(s.passLevel ?? 0);
    this.capacityLevel = Math.min(s.capacityLevel, CAPACITY_LEVELS.length - 1);
    this.speedLevel = Math.min(s.speedLevel, SPEED_LEVELS.length - 1);
    this.stack.capacity = CAPACITY_LEVELS[this.capacityLevel].capacity;
    this.player.speedMul = SPEED_LEVELS[this.speedLevel].mul;
    this.nextPad?.remove();
    this.nextPad = null;
    this.step = 0;
    this.placeNextUnlock();
    this.changed();
  }

  // ---------- Upgrade menu API ----------

  options(): UpgradeOption[] {
    const cap = CAPACITY_LEVELS;
    const spd = SPEED_LEVELS;
    const out: UpgradeOption[] = [
      {
        id: 'capacity',
        group: 'Chef',
        icon: '🎒',
        name: 'Backpack',
        level: this.capacityLevel + 1,
        maxLevel: cap.length,
        effect: cap[this.capacityLevel + 1]
          ? `Carry ${cap[this.capacityLevel].capacity} → ${cap[this.capacityLevel + 1].capacity} items`
          : `Carry ${cap[this.capacityLevel].capacity} items`,
        cost: cap[this.capacityLevel + 1]?.cost ?? null,
      },
      {
        id: 'speed',
        group: 'Chef',
        icon: '👟',
        name: 'Running shoes',
        level: this.speedLevel + 1,
        maxLevel: spd.length,
        effect: spd[this.speedLevel + 1]
          ? `Walk speed ${Math.round(spd[this.speedLevel].mul * 100)}% → ${Math.round(spd[this.speedLevel + 1].mul * 100)}%`
          : `Walk speed ${Math.round(spd[this.speedLevel].mul * 100)}%`,
        cost: spd[this.speedLevel + 1]?.cost ?? null,
      },
    ];
    const pl = this.pass.level;
    out.push({
      id: 'pass',
      group: 'Kitchen',
      icon: '🛎️',
      name: 'Pass shelf',
      level: pl + 1,
      maxLevel: PASS_LEVELS.length,
      effect: PASS_LEVELS[pl + 1] ? `Holds ${PASS_LEVELS[pl].capacity} → ${PASS_LEVELS[pl + 1].capacity} products` : `Holds ${PASS_LEVELS[pl].capacity} products`,
      cost: PASS_LEVELS[pl + 1]?.cost ?? null,
    });
    for (const st of this.stations) {
      if (!st.isUnlocked) continue;
      out.push({
        id: `station:${st.def.id}`,
        group: 'Kitchen',
        icon: ITEMS[st.recipe.output].icon,
        name: MACHINE_NAMES[st.def.machine] ?? st.def.machine,
        level: st.level,
        maxLevel: st.def.levels.length,
        effect: st.describeNextLevel() ?? 'Max level',
        cost: st.nextUpgradeCost,
      });
    }
    for (const role of this.staff.hireable()) {
      out.push({
        id: `hire:${role.id}`,
        group: 'Staff',
        icon: role.icon,
        name: role.title,
        level: 0,
        maxLevel: 0,
        effect: role.blurb,
        cost: role.hireCost,
        verb: 'Hire',
      });
    }
    for (const w of this.staff.workers) {
      out.push({
        id: `staff-speed:${w.name}`,
        group: 'Staff',
        icon: w.role.icon,
        name: `${w.name} · speed`,
        card: { id: w.name, title: w.name, subtitle: w.role.title },
        stat: 'Speed',
        level: w.speedLevel + 1,
        maxLevel: w.role.speed.length,
        effect: w.role.speed[w.speedLevel + 1] ? `Walks ${Math.round((w.role.speed[w.speedLevel + 1] / w.role.speed[w.speedLevel] - 1) * 100)}% faster` : 'Top speed',
        cost: this.staff.nextSpeedCost(w),
      });
      if (w.role.carry.length > 1) out.push({
        id: `staff-carry:${w.name}`,
        group: 'Staff',
        icon: w.role.icon,
        name: `${w.name} · carry`,
        card: { id: w.name, title: w.name, subtitle: w.role.title },
        stat: 'Carry',
        level: w.carryLevel + 1,
        maxLevel: w.role.carry.length,
        effect: w.role.carry[w.carryLevel + 1] ? `Carries ${w.role.carry[w.carryLevel]} → ${w.role.carry[w.carryLevel + 1]}` : `Carries ${w.role.carry[w.carryLevel]}`,
        cost: this.staff.nextCarryCost(w),
      });
    }
    return out;
  }

  /** Number of upgrades the player can afford right now (for the notification badge). */
  affordableCount(): number {
    return this.options().filter((o) => o.cost !== null && o.cost <= this.economy.cash).length;
  }

  buy(id: string): boolean {
    const opt = this.options().find((o) => o.id === id);
    if (!opt || opt.cost === null || !this.economy.spend(opt.cost)) return false;
    if (id === 'capacity') {
      this.capacityLevel++;
      this.stack.capacity = CAPACITY_LEVELS[this.capacityLevel].capacity;
    } else if (id === 'speed') {
      this.speedLevel++;
      this.player.speedMul = SPEED_LEVELS[this.speedLevel].mul;
    } else if (id === 'pass') {
      this.pass.setLevel(this.pass.level + 1);
    } else if (id.startsWith('station:')) {
      this.station(id.slice('station:'.length)).upgrade();
    } else if (id.startsWith('hire:')) {
      this.staff.hire(id.slice('hire:'.length) as RoleId);
    } else if (id.startsWith('staff-speed:') || id.startsWith('staff-carry:')) {
      const name = id.slice(id.indexOf(':') + 1);
      const w = this.staff.workers.find((x) => x.name === name)!;
      if (id.startsWith('staff-speed:')) w.speedLevel++;
      else w.carryLevel++;
    }
    this.changed();
    return true;
  }

  // ---------- Unlock sequence ----------

  private placeNextUnlock() {
    // Skip steps already satisfied (e.g. DEV unlocks).
    while (this.step < UNLOCK_SEQUENCE.length) {
      const s = UNLOCK_SEQUENCE[this.step];
      if (this.station(s.id).isUnlocked) this.step++;
      else break;
    }
    const s = UNLOCK_SEQUENCE[this.step];
    if (!s) return;

    const st = this.station(s.id);
    // In front of the grey footprint, where the drop pads will be once it's built.
    this.nextPad = this.pad(st.localPoint(0, LAYOUT.padZ), ITEMS[st.recipe.output].icon, st.unlockCost, () => {
      st.setUnlocked(true);
      this.advance();
    }, '#5cc96b', 1.9);
  }

  private advance() {
    this.nextPad?.remove();
    this.nextPad = null;
    this.step++;
    this.changed();
    // Small breather so the new thing's pop-in reads before the next goal appears.
    this.tweens.add(0.6, () => {}, () => this.placeNextUnlock());
  }

  // ---------- helpers ----------

  private station(id: string): Station {
    const st = this.stations.find((s) => s.def.id === id);
    if (!st) throw new Error(`Unknown station ${id}`);
    return st;
  }

  private pad(center: THREE.Vector3, icon: string, cost: number, onPaid: () => void, color: string, size: number) {
    return new PricePad(this.scene, this.tweens, this.economy, this.zones, this.player.position, center, icon, cost, onPaid, { color, size });
  }
}
