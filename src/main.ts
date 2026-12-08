import * as THREE from 'three';
import './style.css';
import type { IngredientKind } from './data/items';
import { STATIONS } from './data/stations';
import { GARDEN, PASS, STACK } from './game/config';
import { Customers } from './game/Customers';
import { Economy } from './game/Economy';
import { Engine } from './game/Engine';
import { createItemMesh } from './game/Items';
import { Input } from './game/Input';
import { Player } from './game/Player';
import { Progression } from './game/Progression';
import { Source } from './game/Source';
import { Stack } from './game/Stack';
import { TrashBin } from './game/TrashBin';
import { PassShelf } from './game/PassShelf';
import { Dining } from './game/Dining';
import { Comments } from './game/Comments';
import { Alerts } from './game/Alerts';
import { UpgradeMenu } from './game/UpgradeMenu';
import { HireCard } from './game/HireCard';
import { SaveSystem } from './game/SaveSystem';
import { Staff } from './game/staff/Staff';
import { Station } from './game/Station';
import { Tweens } from './game/Tweens';
import { World } from './game/World';
import { Zones } from './game/Zones';

// Composition root: build systems, connect them, run them in a fixed order each frame.

const engine = new Engine(document.getElementById('app')!);
const input = new Input(document.getElementById('joystick')!, document.getElementById('joystick-knob')!);
const world = new World(engine.scene);
const player = new Player(engine.scene);
const tweens = new Tweens();
const zones = new Zones(engine.scene);
const stack = new Stack(player.root, tweens);

// Garden: one source per row, model on the left, pile toward the kitchen.
const kinds: IngredientKind[] = ['fruit', 'milk', 'flour'];
const sources = kinds.map((kind, i) => {
  const z = GARDEN.rows[i];
  const src = new Source(engine.scene, tweens, kind, new THREE.Vector3(GARDEN.sourceX, 0, z), new THREE.Vector3(GARDEN.pileX, 0, z));
  zones.add({
    center: src.pileCenter,
    radius: GARDEN.zoneRadius,
    interval: STACK.harvestInterval,
    onStay: () => {
      if (stack.isFull) return;
      const item = src.harvest();
      if (item) stack.receive(item, kind);
    },
  });
  return src;
});

// Kitchen workstations. Locked ones stay hidden until a price pad unlocks them (step 4).
const bubbleLayer = document.getElementById('bubbles')!;
const stations = STATIONS.map((def) => new Station(def, engine.scene, tweens, stack, zones, world));

// Shop front: wallet + cash pile, and customers queuing outside the counter.
const economy = new Economy(engine.scene, tweens, zones, player.position);
const customers = new Customers(engine.scene, tweens, stack, economy, stations, bubbleLayer, zones);

// Pass shelf behind the counter: stocked by the player, served from by the server.
const pass = new PassShelf(engine.scene, tweens, stack, zones, world);

// Staff roster (hired from the upgrade menu).
const staff: Staff = new Staff(engine.scene, tweens, stations, sources, {
  shelf: pass,
  queue: customers,
  spot: new THREE.Vector3(PASS.serverSpot.x, 0, PASS.serverSpot.z),
}, {
  open: (): boolean => dining.unlocked,
  plates: () => dining.platePickups(),
  tub: () => dining.tubTarget,
  requests: () => dining.requests(),
});

// Dining room expansion: offered once a counter server is on staff.
const dining: Dining = new Dining(engine.scene, tweens, economy, zones, world, stack, stations, customers, player.position, bubbleLayer, (): boolean =>
  staff.has('server'),
);

// Feedback layer: customer comments (diagnostics with jokes) and the attention overlay.
const comments = new Comments(bubbleLayer);
customers.comments = comments;
dining.comments = comments;
customers.inStock = (kind) => stack.has(kind) || pass.has(kind) || stations.some((s) => s.recipe.output === kind && s.outputCount > 0);
dining.hasBusboy = () => staff.has('busboy');
const alerts = new Alerts(
  [
    { name: 'Counter', icon: '🛎️', visible: () => true, troubles: () => customers.troubles() },
    { name: 'Dining', icon: '🍽️', visible: () => dining.unlocked, troubles: () => dining.troubles() },
  ],
  document.getElementById('area-chips')!,
  bubbleLayer,
);

// Everything the player can buy: unlock sequence, station upgrades, carry capacity, helpers.
const progression = new Progression(engine.scene, tweens, economy, zones, player, stack, stations, staff, pass);

// Upgrade button with notification badge + bottom-sheet menu.
const upgradeMenu = new UpgradeMenu(progression, economy);
const hireCard = new HireCard();
staff.onHire((w) => {
  upgradeMenu.close();
  hireCard.show(w);
});

// Trash bin for items the player no longer wants.
const bin = new TrashBin(engine.scene, tweens, stack, zones, world);

// MAX bubble follows the chef's head in screen space.
const maxBubble = document.getElementById('max-bubble')!;
const head = new THREE.Vector3();
function updateMaxBubble() {
  maxBubble.classList.toggle('show', stack.isFull);
  if (!stack.isFull) return;
  head.copy(player.position).add(new THREE.Vector3(0, 2.8, 0)).project(engine.camera);
  const x = (head.x * 0.5 + 0.5) * window.innerWidth;
  const y = (-head.y * 0.5 + 0.5) * window.innerHeight;
  maxBubble.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
}

// Save / load (localStorage). Load after every system exists, then snap the camera.
const saves = new SaveSystem({ scene: engine.scene, economy, customers, progression, stations, stack, staff, player, pass, dining });
saves.load();
const resetBtn = document.getElementById('reset-btn')!;
let resetArmed = 0;
resetBtn.addEventListener('click', () => {
  if (resetArmed) return saves.reset();
  resetBtn.classList.add('armed');
  resetBtn.textContent = 'Tap again to erase';
  resetArmed = window.setTimeout(() => {
    resetArmed = 0;
    resetBtn.classList.remove('armed');
    resetBtn.textContent = 'Start over';
  }, 3000);
});

const { right, up } = engine.screenAxes();
const moveWorld = new THREE.Vector3();
engine.follow(player.position, 0, true);

engine.onUpdate((dt, t) => {
  input.update();
  moveWorld.set(0, 0, 0).addScaledVector(right, input.move.x).addScaledVector(up, input.move.y);
  player.update(dt, moveWorld, world);
  for (const s of sources) s.update(dt, t);
  zones.update(dt, player.position);
  tweens.update(dt);
  stack.update(dt, player.velocity, player.root.rotation.y);
  engine.follow(player.position, dt);
  for (const st of stations) st.update(dt, t, engine.camera); // after camera: bubbles project correctly
  customers.update(dt, engine.camera);
  bin.update(dt);
  staff.update(dt, engine.camera);
  dining.update(dt, engine.camera);
  comments.update(dt, engine.camera);
  alerts.update(dt, engine.camera);
  saves.update(dt);
  updateMaxBubble();
});

engine.start();

// Debug handle for automated play-tests: open with ?debug to expose game objects on window.
if (new URLSearchParams(location.search).has('debug')) {
  Object.assign(window, { __game: { createItemMesh, player, stack, sources, stations, economy, customers, bin, progression, upgradeMenu, staff, saves, pass, dining, engine } });
}
