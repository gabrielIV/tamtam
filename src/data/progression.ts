// What the player can buy, and in what order. Price pads read this; nothing else hard-codes costs.

/** Unlocks appear one at a time, in this order, so there is always exactly one "next goal".
 *  Cost of each = the station's levels[0].cost. Staff are hired from the menu (data/staff.ts). */
export const UNLOCK_SEQUENCE: { kind: 'station'; id: string }[] = [
  { kind: 'station', id: 'smoothie-1' },
  { kind: 'station', id: 'dough-1' },
  { kind: 'station', id: 'bun-1' },
];

/** Carry capacity levels. Index 0 is the starting capacity (no cost). */
export const CAPACITY_LEVELS = [
  { capacity: 6, cost: 0 },
  { capacity: 8, cost: 30 },
  { capacity: 10, cost: 70 },
  { capacity: 12, cost: 140 },
];

/** Walking speed levels (multiplier on PLAYER.speed). */
export const SPEED_LEVELS = [
  { mul: 1, cost: 0 },
  { mul: 1.12, cost: 40 },
  { mul: 1.25, cost: 90 },
  { mul: 1.4, cost: 170 },
];

/** Pass shelf capacity levels (index 0 is the starting shelf). */
export const PASS_LEVELS = [
  { capacity: 12, cost: 0 },
  { capacity: 18, cost: 80 },
  { capacity: 24, cost: 160 },
];
