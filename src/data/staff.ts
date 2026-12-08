import type { IngredientKind, ItemKind } from './items';

// Staff roles. Gatherers bring a raw ingredient from its garden source to whichever station pad
// for that ingredient is emptiest. Kitchen hands move an intermediate product from one station's
// tray to another station's pad. Nobody serves customers or collects sellable products: that stays
// the player's job, where the rating tension lives.

export type RoleId = 'picker' | 'milkman' | 'miller' | 'baker' | 'server' | 'busboy' | 'waiter';

export interface RoleDef {
  id: RoleId;
  title: string; // "Orange picker"
  icon: string;
  blurb: string; // shown in the menu and on the welcome card
  welcome: string; // flavour line on the welcome card
  /** What the worker carries. */
  item: ItemKind;
  /** Where it picks up: a garden source, a station's output tray, or (server) the pass shelf. */
  from:
    | { kind: 'source'; source: IngredientKind }
    | { kind: 'tray'; station: string }
    | { kind: 'pass' }
    | { kind: 'tables' } // busboy: dirty plates from dining tables
    | { kind: 'diners' }; // waiter: pass shelf → seated diners
  /** Role appears in the menu once this is unlocked: a station id, 'dining', or null (from the start). */
  requires: string | null;
  hireCost: number;
  look: { body: number; hat: 'straw' | 'cap' | 'bandana' | 'toque' | 'bowtie'; hatColor: number };
  /** Level tables; index 0 is the starting value. */
  speed: number[];
  carry: number[];
}

const speed = [3.4, 4.1, 4.9];
const carry = [3, 4, 5];

export const ROLES: RoleDef[] = [
  {
    id: 'picker', title: 'Orange picker', icon: '🍊', item: 'fruit',
    blurb: 'Picks oranges and fills the emptiest orange pad.',
    welcome: 'Knows every branch of that tree by heart.',
    from: { kind: 'source', source: 'fruit' }, requires: null, hireCost: 60,
    look: { body: 0xffc38a, hat: 'straw', hatColor: 0xf3d27a }, speed, carry,
  },
  {
    id: 'milkman', title: 'Milkman', icon: '🥛', item: 'milk',
    blurb: 'Milks the cow and keeps the milk pads topped up.',
    welcome: 'The cow already likes them more than you.',
    from: { kind: 'source', source: 'milk' }, requires: 'smoothie-1', hireCost: 90,
    look: { body: 0xb9e3ff, hat: 'cap', hatColor: 0x3d8bfd }, speed, carry,
  },
  {
    id: 'miller', title: 'Miller', icon: '🌾', item: 'flour',
    blurb: 'Brings flour from the windmill to the mixer.',
    welcome: 'Covered in flour before the first shift even starts.',
    from: { kind: 'source', source: 'flour' }, requires: 'dough-1', hireCost: 140,
    look: { body: 0xe8d5b5, hat: 'bandana', hatColor: 0xb5824f }, speed, carry,
  },
  {
    id: 'baker', title: 'Baker', icon: '🍞', item: 'dough',
    blurb: 'Carries dough from the mixer to the oven.',
    welcome: 'Has strong opinions about crust.',
    from: { kind: 'tray', station: 'dough-1' }, requires: 'bun-1', hireCost: 200,
    look: { body: 0xffd6e0, hat: 'toque', hatColor: 0xffffff }, speed, carry,
  },
  {
    // Capstone of the counter rung: takes over the queue so the player can expand.
    // Deliberately slower than the player, and serves only what's stocked on the pass shelf.
    id: 'server', title: 'Server', icon: '🛎️', item: 'smoothie',
    blurb: 'Serves the counter queue from the pass shelf. You keep the shelf stocked.',
    welcome: 'Remembers every regular\'s order. Mostly.',
    from: { kind: 'pass' }, requires: 'bun-1', hireCost: 450,
    look: { body: 0xd7c8ff, hat: 'bowtie', hatColor: 0x2b2230 }, speed: [2.6, 3.1, 3.6], carry: [1],
  },
  {
    // First relief of the dining rung: takes over plate clearing. The player still serves tables.
    id: 'busboy', title: 'Busboy', icon: '🧽', item: 'plate',
    blurb: 'Clears dirty plates from the tables and washes them at the tub.',
    welcome: 'Can carry a tower of plates without looking.',
    from: { kind: 'tables' }, requires: 'dining', hireCost: 300,
    look: { body: 0xc8f0d0, hat: 'cap', hatColor: 0x3e9a4b }, speed: [3.6, 4.3, 5.0], carry: [4, 6, 8],
  },
  {
    // Capstone of the dining rung: serves seated diners from the SAME pass shelf as the counter server,
    // so keeping the shelf stocked with the right mix becomes the player's main job.
    id: 'waiter', title: 'Waiter', icon: '🤵', item: 'smoothie',
    blurb: 'Serves seated diners from the pass shelf, longest-waiting first.',
    welcome: 'Has never dropped a tray. Allegedly.',
    from: { kind: 'diners' }, requires: 'dining', hireCost: 650,
    look: { body: 0xffe6a8, hat: 'bowtie', hatColor: 0xc0392b }, speed: [2.8, 3.4, 4.0], carry: [1],
  },
];

/** Upgrade price for level index i (1-based next level) of a role. */
export const staffUpgradeCost = (role: RoleDef, nextLevel: number) => Math.round(role.hireCost * (0.5 + 0.6 * (nextLevel - 1)));

export const STAFF_NAMES = [
  'John', 'Emma', 'Oliver', 'Lucy', 'Harry', 'Grace', 'Jack', 'Sophie', 'George', 'Daisy',
  'Charlie', 'Molly', 'Alfie', 'Rosie', 'Freddie', 'Poppy', 'Sam', 'Lily', 'Ben', 'Ellie',
];

/** Where new staff walk in (just inside the kitchen door). */
export const STAFF_SPAWN = { x: 0.6, z: 0 };
