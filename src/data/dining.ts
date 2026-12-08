// Dining room: the second rung of the tension ladder (design.md §3a).
// New problem: WHERE to go. Diners sit at tables, order there, eat, and leave cash and a dirty plate.
// The player chooses the pressure by buying tables one at a time.

export const DINING = {
  /** Expansion cost; the pad appears once a counter server has been hired. */
  expansionCost: 500,
  expansionPad: { x: 12.7, z: 4.6 },
  /** Floor area east of the kitchen (the kitchen's east wall is at x = 14). */
  area: { x0: 14.25, x1: 25.25, z0: -6.75, z1: 7.0 },
  /** Gap in the dining room's front wall where diners walk in. */
  entrance: { x0: 18.7, x1: 21.1 },
  /** Walkway between the two table columns; diners use it to reach their seat. */
  laneX: 19.9,
  /** Table slots (two columns, three rows, wide aisles). The first two come with the room. */
  tables: [
    { x: 17.1, z: 2.4, cost: 0 },
    { x: 22.7, z: 2.4, cost: 0 },
    { x: 17.1, z: -1.2, cost: 150 },
    { x: 22.7, z: -1.2, cost: 220 },
    { x: 17.1, z: -4.6, cost: 300 },
    { x: 22.7, z: -4.6, cost: 400 },
  ],
  /** Half-size of a table's collider: just the tabletop, so stools never block the chef. */
  tableCollider: 0.45,
  tableRadius: 1.35, // interaction ring around a table
  /** Dish tub in the front-right corner; plates are washed here. */
  tub: { x: 24.4, z: 5.6, padX: 23.0 },
  spawnPoint: { x: 19.9, z: 20 },
  entrancePoint: { x: 19.9, z: 8.3 },
  exitPoint: { x: 27, z: 17 },
  /** Seconds between diners (scaled by the shop rating like the counter). */
  spawnEvery: 6,
  happyFor: 16,
  maxWait: 45,
  eatTime: 3.5,
  /** Dine-in pays more than the counter. */
  priceMul: 1.5,
  happyTip: 0.3,
} as const;
