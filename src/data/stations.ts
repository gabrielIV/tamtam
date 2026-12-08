import type { ItemKind } from './items';

// Recipes and workstations are pure data. A station = one fixed recipe, a position,
// an unlock cost and a level table. Adding content should never require new logic.

export interface Recipe {
  inputs: Partial<Record<ItemKind, number>>;
  output: ItemKind;
  /** Base craft seconds at level 1. */
  time: number;
  /** Base sale value (used by customers in step 3). */
  value: number;
}

export const RECIPES = {
  juice: { inputs: { fruit: 1 }, output: 'juice', time: 3, value: 5 },
  smoothie: { inputs: { fruit: 1, milk: 1 }, output: 'smoothie', time: 6, value: 15 },
  dough: { inputs: { flour: 1, milk: 1 }, output: 'dough', time: 5, value: 0 },
  bun: { inputs: { dough: 1 }, output: 'bun', time: 8, value: 40 },
} satisfies Record<string, Recipe>;

export type RecipeId = keyof typeof RECIPES;

/** Per-level stats. Index 0 = level 1. */
export interface StationLevel {
  /** Multiplier on the recipe's base time (lower = faster). */
  timeMul: number;
  /** Finished items the table can hold before it stops crafting. */
  outputCap: number;
  /** Items of each ingredient that can pile up on that ingredient's drop pad. */
  pileCap: number;
  /** Cost to reach this level (level 1 cost is the unlock cost). */
  cost: number;
}

export type MachineKind = 'juicer' | 'blender' | 'mixer' | 'oven';

export interface StationDef {
  id: string;
  recipe: RecipeId;
  machine: MachineKind;
  /** Table centre (world x/z). */
  x: number;
  z: number;
  /** Direction the table front faces (radians around Y; 0 = +z). */
  facing: number;
  levels: StationLevel[];
}

const STANDARD_LEVELS = (unlock: number): StationLevel[] => [
  { timeMul: 1.0, outputCap: 3, pileCap: 6, cost: unlock },
  { timeMul: 0.8, outputCap: 4, pileCap: 8, cost: Math.round(unlock * 1.5 + 35) },
  { timeMul: 0.65, outputCap: 5, pileCap: 10, cost: Math.round(unlock * 2.5 + 80) },
  { timeMul: 0.5, outputCap: 6, pileCap: 12, cost: Math.round(unlock * 4 + 160) },
];

export const STATIONS: StationDef[] = [
  { id: 'juice-1', recipe: 'juice', machine: 'juicer', x: 1.4, z: -5.4, facing: 0, levels: STANDARD_LEVELS(0) },
  { id: 'smoothie-1', recipe: 'smoothie', machine: 'blender', x: 6.1, z: -5.4, facing: 0, levels: STANDARD_LEVELS(40) },
  { id: 'dough-1', recipe: 'dough', machine: 'mixer', x: 10.8, z: -5.4, facing: 0, levels: STANDARD_LEVELS(120) },
  { id: 'bun-1', recipe: 'bun', machine: 'oven', x: 12.6, z: 0.6, facing: -Math.PI / 2, levels: STANDARD_LEVELS(160) },
];
