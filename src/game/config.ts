// Central tuning values. Gameplay feel lives here, not scattered through the code.

export const PALETTE = {
  grass: 0x7ccf6a,
  grassDark: 0x5fb352,
  path: 0xf1d9a7,
  kitchenFloor: 0xf7e6c4,
  kitchenTileLine: 0xe8cf9f,
  wall: 0xffc93c,
  wallTrim: 0xc97b3d,
  treeLeaf: 0x3fa34d,
  treeTrunk: 0x8a5a35,
  player: 0xffb347,
  playerApron: 0xffffff,
  skyTop: 0xbfe8ff,
} as const;

export const PLAYER = {
  speed: 7, // world units per second
  turnSpeed: 14, // radians per second toward movement direction
  radius: 0.45,
} as const;

export const CAMERA = {
  viewHeight: 26, // world units visible vertically (orthographic zoom)
  pitchDeg: 50,
  yawDeg: 45,
  distance: 40,
  followLerp: 6,
} as const;

export const WORLD = {
  halfSize: 22, // tree ring half-extent
  /** Where the chef can walk (the dining room extends east past the tree ring). */
  bounds: { minX: -20.5, maxX: 24.8, minZ: -20.5, maxZ: 20.5 },
  kitchen: { x: 6, z: 0, w: 16, d: 14 }, // kitchen floor rectangle (centre, size)
  garden: { x: -11, z: 0, w: 14, d: 22 }, // ingredient garden area
  counter: { x: 6, w: 5 }, // serving counter in the kitchen's front wall (z = kitchen front)
  eastDoor: { z0: 3.0, z1: 6.0 }, // segment of the kitchen's east wall that opens into the dining room
} as const;

export const STACK = {
  startCapacity: 6,
  baseY: 0.55, // local height of the first item on the chef's back
  backZ: -0.62, // behind the chef (local +z is forward)
  harvestInterval: 0.12, // seconds between items while standing at a source
  leanPerAccel: 0.012,
  maxLean: 0.9,
  springK: 90,
  springDamp: 9,
} as const;

export const GARDEN = {
  sourceX: -14.5,
  pileX: -10.3,
  rows: [-6, 0, 6], // z positions for fruit, milk, flour
  zoneRadius: 1.7,
} as const;

export const DEV = {
  /** Until price pads exist (step 4), show every station. Set false to test unlock flow. */
  unlockAllStations: false,
} as const;

export const SHOP = {
  serveZone: { x: 6, z: 5.6, radius: 1.3 },
  cashPile: { x: 10.4, z: 5.2, radius: 1.2 },
  queueStart: { x: 6, z: 8.4 }, // first customer stands here, the rest line up behind (+z)
  queueGap: 1.3,
  spawnPoint: { x: 6, z: 20 },
  exitPoint: { x: 16, z: 18 },
  maxQueue: 4,
  spawnEvery: 5, // seconds between arrivals while the queue has room
  walkSpeed: 3.2,
  /** Patience in seconds once at the front of the queue: happy below happyFor, leaves at maxWait. */
  happyFor: 14,
  maxWait: 40,
  happyTip: 0.2, // +20% when served while still happy
  bundleValue: 5, // cash per bundle in the pile
} as const;

export const BIN = { x: -1.3, z: 5.4, padX: 0.25 } as const; // trash bin by the door, front-left corner

export const RATING = {
  /** Stars recorded per outcome. */
  happy: 5,
  meh: 4,
  upset: 2,
  walkout: 1,
  window: 12, // rating = mean of the last N outcomes
  seed: [4, 4, 4], // starting history so the first serve doesn't swing it wildly
  /** Arrival interval multiplier at 1 star and at 5 stars (linear between). */
  spawnMulAt1: 1.5,
  spawnMulAt5: 0.65,
} as const;

export const PADS = {
  /** Seconds the player must stand on a price pad before money starts flowing (avoids accidental buys). */
  armDelay: 0.35,
  /** A full payment takes about this many ticks regardless of price. */
  ticksToFill: 24,
  tick: 0.05,
} as const;

/** Pass shelf behind the counter: the player stocks finished products here; the server serves from it. */
export const PASS = {
  shelf: { x: 2.2, z: 6.35, w: 2.2 }, // against the front wall, left of the counter opening
  pad: { x: 2.2, z: 5.0 },
  serverSpot: { x: 5.2, z: 5.8 }, // where the server stands to hand items over
} as const;
