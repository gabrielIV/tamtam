# Tamu Tamu — Architecture

Stack: Vite 8, TypeScript 5.9 (strict), Three.js r187. No UI framework: rendering is Three.js on a single canvas; HUD is static HTML/CSS overlaid and updated by direct DOM writes. Rationale: all game state changes per frame; a reconciler between game state and scene adds cost and indirection without benefit.

## 1. Module map (current)

```mermaid
flowchart TD
  main[main.ts<br/>composition root + per-frame wiring]
  cfg[config.ts<br/>palette, tuning constants]
  eng[Engine.ts<br/>renderer, scene, ortho camera,<br/>lights, loop, follow cam]
  inp[Input.ts<br/>floating joystick + keys]
  wld[World.ts<br/>static env + colliders]
  ply[Player.ts<br/>chef mesh, movement, collision]
  main --> eng & inp & wld & ply
  eng & wld & ply --> cfg
  ply -. reads colliders .-> wld
```

`main.ts` is the only place modules are connected. Modules do not import each other except for types and `config.ts`. Planned systems follow the same rule.

## 2. Frame order

`Engine.start()` drives `renderer.setAnimationLoop`. Per frame: `THREE.Timer` updates; `dt` is clamped to 1/20 s so a stalled frame cannot teleport entities; registered updaters run in registration order; scene renders.

```mermaid
sequenceDiagram
  participant L as Animation loop
  participant I as Input
  participant P as Player
  participant E as Engine
  L->>I: update() → move {x,y} screen-space
  L->>P: update(dt, moveWorld, world)
  P->>P: velocity lerp → integrate → collide → clamp → anim
  L->>E: follow(player.position, dt)
  L->>E: render
```

Planned insertion order once systems exist: Input → Player → Sources → Stack → Workstations → Helpers → Customers → Economy → Camera → HUD sync → render. Systems that read others' results run after them; HUD reads last.

## 3. Coordinates and camera

World is Y-up, ground plane y=0, units ≈ metres (chef ≈ 2.2 tall). Camera is orthographic, positioned at `target + offset`, offset from yaw 45° and pitch 50° at distance 40, `lookAt(target)`. Vertical view is `CAMERA.viewHeight` (26) world units on portrait; ×0.8 on landscape; horizontal derives from aspect. Zoom is changed only via `viewHeight`.

Camera-relative movement uses two horizontal basis vectors derived from yaw:

- screen right = (cos yaw, 0, −sin yaw)
- screen up = (−sin yaw, 0, −cos yaw)

`moveWorld = right·input.x + up·input.y`. Input is already normalised to magnitude ≤ 1 with a 0.12 dead zone.

Follow uses frame-rate-independent exponential smoothing: `k = 1 − exp(−followLerp·dt)`. The sun and its target move with the camera target so the 44×44 shadow frustum always covers the visible area at constant shadow resolution (2048²).

## 4. Rendering conventions

- Tone mapping: `NeutralToneMapping` (keeps saturated toy colours; ACES desaturated them).
- Shadows: `PCFShadowMap` (PCFSoft is removed in r187). Every dynamic or raised mesh sets `castShadow`; floors set `receiveShadow`.
- Materials: `MeshStandardMaterial`, metalness 0, roughness 0.7–0.9 for environment; food will use lower roughness for gloss.
- Repeated geometry uses `InstancedMesh` (trees now; ingredient items, cash, stack items later). Target: total draw calls < 100, 60 fps on mid-range Android.
- Pixel ratio capped at 2.

## 5. Collision

Static walls register axis-aligned boxes `{minX,maxX,minZ,maxZ}` in `World.colliders`. The player is a circle (r = 0.45). Per frame, after integration, each box's closest point to the player centre is computed by clamping; on overlap, the player is pushed out along that vector to distance r. World bounds clamp last. O(n) over walls; adequate below ~100 colliders, beyond which a uniform grid is the upgrade path. No physics engine: all motion (items, piles, bounces) will be scripted tweens and springs, which are cheaper and more controllable than rigid bodies.

## 6. Input

Floating joystick: first pointer down anywhere sets origin and shows the base; drag is clamped to 50 px; output `y` is inverted to screen-up-positive. Only the first active pointer is tracked. Keyboard (WASD/arrows) adds to the stick vector, then the sum is clamped to unit length. `touch-action: none` on the document prevents scroll/zoom.

## 7. Planned systems

```mermaid
classDiagram
  class Item { kind: ItemKind; mesh/instanceId }
  class Stack { items: Item[]; capacity; push(); take(kind); wobble(dt) }
  class Source { kind; regen; pileCap; pile: Item[] }
  class Workstation { recipe; slots; timer; outputs; outputCap }
  class Recipe { inputs: ItemKind[]; output: ItemKind; time; value }
  class Customer { order: ItemKind; wait; mood }
  class Economy { cash; piles; pads }
  class Pad { cost; paid; unlocks: () => void }
  class Zone { center; radius; onStay(dt) }
  Workstation --> Recipe
  Source ..> Zone
  Workstation ..> Zone
  Pad ..> Zone
  Stack o-- Item
```

Key decisions:

- **Proximity zones are the only interaction primitive.** Every source, table input, table output, counter, cash pile and pad is a `Zone` with `onStay(dt)` throttled by a per-zone tick interval (e.g. one item per 0.08 s). This enforces the zero-tap pillar structurally.
- **Data-driven content.** `ItemKind`, recipes, sources, pad costs and unlock graph live in typed data tables (`src/data/*.ts`), not in class code. Adding a recipe must not require new logic.
- **Item transfer is a tween, not a teleport.** Moving an item between owners (source → stack → table → stack → customer) runs a short arc tween (~0.25 s) before ownership changes; game logic treats ownership as immediate, visuals lag deliberately.
- **Shared item rendering.** One `InstancedMesh` per item kind; items own an instance index. Matrix updates batched per frame.
- **Save state** (when added): serialise economy, unlocked pads, stack contents, table states to localStorage, versioned schema.

## 8. Workstations (implemented)

`data/stations.ts` defines `RECIPES` (inputs as kind→count, output, base time, value) and `STATIONS` (recipe, machine model, x/z, facing, `levels[]`). Each level row holds `timeMul`, `outputCap`, `pileCap` and `cost`; `levels[0].cost` is the unlock cost, 0 = unlocked at start.

Layout is defined in the table's local frame (+z = front) and transformed with `group.localToWorld`, so rotated tables (the oven faces −x) need no special cases: input pads at `z = d/2 + 0.95`, x from `LAYOUT.padX[inputCount]`; collection ring at `(1.4, d/2 + 0.85)` beside the tray.

```mermaid
flowchart LR
  P[Player stack] -- pad zone 0.1 s: take(kind) --> A[(Pad pile: kind A)]
  P -- pad zone --> B[(Pad pile: kind B)]
  A & B -- idle ∧ outputs < outputCap ∧ every pile ≥ batch --> M[Machine: craft timer]
  M --> T[(Tray outputs)]
  T -- collect ring 0.14 s, stack not full --> P
```

`Station` state: `unlocked`, `level`, `inputs[]` (`{kind, center, pad, zone, pile: Object3D[]}`), `crafting` + `craftT`, `outputs[]`. Pile meshes stay in the scene at grid slots (2×2 per layer) until consumed, when they arc into the machine mouth and are removed.

Signage (`Signs.ts`): `FloorPad` (canvas texture: icon, dashed border turning red when full, live label; redraws only when the label changes), `IconBadge` (camera-facing product icon + level stars; redrawn on level change), `ProgressBar` (camera-facing, depthTest off). All world-space; no per-station DOM.

Unlock/upgrade API for the pad system: `isUnlocked`, `unlockCost`, `setUnlocked(bool)` (toggles table, pads, zones, badge), `level`, `stats`, `craftTime`, `nextUpgradeCost` (null at max), `upgrade()`. Stations do not handle money. The table collider is registered only while unlocked, so the unlock pad on the empty spot can be stood on. `localPoint(x,z)` maps table-local offsets using position + facing only (never scale, which pop-in animations change). Helper API: `pileRoom(kind)`, `padCenter(kind)`, `addToPile(kind, obj)`. `DEV.unlockAllStations` overrides locks for testing.

## 9. Customers and economy (implemented)

Serving counter fills an opening in the kitchen's front wall (`WORLD.counter`); customers stay outside it, so they need no collision with the player. `Customers` keeps an ordered `queue`; slot i targets `queueStart + i·queueGap` along +z, so serving the front customer moves everyone up automatically. Arrival every `SHOP.spawnEvery` s while `queue < maxQueue`; the order is drawn uniformly from outputs of unlocked stations with `value > 0`, so locked recipes are never ordered. Only the front customer shows an order and accrues `wait`: below `happyFor` happy (+`happyTip`), then meh, then upset; at `maxWait` they leave unpaid. No other penalty.

Serve zone (in front of the counter, 0.2 s tick): if the front customer is queued and the stack holds its order, `stack.take` → arc to the customer → `economy.pay(amount)`. The customer is removed from the queue at take time, not on arrival of the item.

`Economy` holds `cash` and a physical pile. `pay` splits an amount into bundles of `SHOP.bundleValue` that arc into a 2×3-per-layer stack on the green tray; the pile zone (0.05 s tick) banks one bundle per tick into `cash` with a HUD bump. Spending API for pads: `canAfford(n)`, `spend(n)` (returns false and changes nothing if short), `onChange(fn)`.

## 10. Bin and rating (implemented)

`TrashBin`: a `FloorPad` + non-ringed zone (0.15 s) that calls `Stack.takeTop()` and arcs the item into the bin. Zone rings render at y = 0.12, above the kitchen floor top (0.1).

`Customers` keeps `history` (stars per outcome, window 12, seeded `[4,4,4]`), exposes `rating` and `spawnInterval = SHOP.spawnEvery × lerp(spawnMulAt1, spawnMulAt5, (rating−1)/4)`, and writes the HUD `#rating-value`. Tuning lives in `RATING` in `config.ts`.

## 11. Progression, price pads, helpers (implemented)

Data: `data/progression.ts` (`UNLOCK_SEQUENCE`, `HELPERS`, `CAPACITY_LEVELS`, `CAPACITY_PAD`); station unlock/upgrade costs stay in `data/stations.ts`.

`PricePad`: `FloorPad` + non-ringed zone at `PADS.tick` (0.05 s). Per tick, after `armDelay` of continuous presence: pay `min(ceil(cost/ticksToFill), remaining, cash)` via `Economy.spend`, fly a coin, redraw. On full payment `active=false` and `onPaid()` runs. `reprice(cost)` reactivates with `needsReentry=true`, cleared when the player leaves the zone. `remove()` disables the zone and shrinks the mesh.

`Progression` owns the unlock pads and the upgrade model. Unlock sequence: skips steps already satisfied, places one pad (stations: at `localPoint(0, LAYOUT.padZ)`, in front of the footprint), and on payment applies it (`Station.setUnlocked(true)` or `hire`) then places the next after 0.6 s. Upgrade model: `options()` returns `UpgradeOption[]` (`id`, `group`, `icon`, `name`, `level`, `maxLevel`, `effect`, `cost | null`) built from `CAPACITY_LEVELS`, `SPEED_LEVELS` and each unlocked station (`Station.describeNextLevel()`, `nextUpgradeCost`); `buy(id)` spends via `Economy.spend` and applies (`Stack.capacity`, `Player.speedMul`, `Station.upgrade()`); `affordableCount()` feeds the badge; `onChange` fires on unlocks and purchases.

`UpgradeMenu` (DOM): button + badge + toast + bottom sheet, re-rendered on `Economy.onChange` / `Progression.onChange` while open. Every UI element carries `data-ui`; `Input` ignores pointerdowns inside `[data-ui]` so taps never start the joystick. `PricePad.reprice` / `needsReentry` remain for future repeatable floor pads.

Locked stations render `ghostFootprint()` (canvas texture: grey fill, dashed border, faded 🔒 + product) at table size and yaw; hidden on unlock.

## 12. Staff module (implemented)

```mermaid
flowchart LR
  subgraph data
    R[ROLES: item, from, requires, hireCost, look, speed[], carry[]]
  end
  S[Staff: roster, hire, defaultJob, assign] --> W[Worker]
  R --> S
  W -- runs --> J[Job: RunnerJob]
  J --> P[PickupPoint: sourcePickup / trayPickup]
  J --> T[targets(): DropTarget[] via padsFor]
  W --> M[modifiers: speedMul, carryMul, canWork, remaining]
  W --> N[nav.planPath]
```

Four concerns are kept apart so each can grow independently:
- **Identity** (`Worker.name`, `Worker.role`) — fixed at hire.
- **Stats** — `speed = role.speed[speedLevel] × Π modifier.speedMul`, `carry = round(role.carry[carryLevel] × Π carryMul)`, `canWork = every modifier.canWork !== false`. Modifiers may expire (`remaining` seconds). Tiredness, sickness, morale or boosts are new modifiers, not new code paths.
- **Assignment** — a `Job` (today only `RunnerJob {item, pickup, targets()}`); `Worker.assign(job)` / `Staff.assign(worker, job)` swap it at runtime. `targets()` is re-evaluated each trip, so newly unlocked stations are served automatically. Adapters: `sourcePickup(Source)`, `trayPickup(Station)` (uses `Station.takeOutput()`, intermediates only), `padTarget(Station, kind)`.
- **Movement** — `nav.planPath(from, to)`: straight lines plus doorway waypoints; swap for a grid/navmesh without touching jobs.

Server: `ServerJob {shelf, queue, spot, handover}` wired to `PassShelf` and `Customers` (`frontOrder()`, `serveItem(obj, kind)`; player serving now goes through the same `serveItem`). States: `waiting (poll 0.3 s: front order on shelf?) → toShelf (take) → toSpot → handing (after handover s: serveItem; if the order changed, returning → put back on shelf)`. Roles whose `carry` table has one entry get no carry upgrade row.

`PassShelf`: two-tier shelf against the front wall, `PASS` pad zone (0.1 s) pulls any `SELLABLE` kind (recipe outputs with value > 0) via `Stack.takeAnyOf`; `has/take/put/kinds/restore`. Saved as `pass?: ItemKind[]` (optional, so older v1 saves load).

Runner worker state machine: `toPickup → loading (0.25 s/item; leave when full, or holding ≥1 and pickup empty) → toTarget (neediest target = lowest fill with room) → unloading (0.2 s/item; re-target if the pad fills) → toPickup`; `idle` retries every 0.5 s when no target has room. A worker that cannot work (modifier) freezes in place.

Hiring: `Staff.hireable()` = roles whose `requires` station is unlocked and not yet on staff. `Progression.options()` adds a `hire:<role>` row (verb "Hire") per hireable role and `staff-speed:<name>` / `staff-carry:<name>` rows per worker (cost `staffUpgradeCost(role, level)`). `Staff.onHire` → `HireCard.show(worker)` (DOM, text only) and closes the menu. Name tags are camera-facing canvas planes above the carried stack.

## 13. Save system (implemented)

`SaveSystem` writes one JSON object (`v: 1`) to `localStorage['tamu-tamu-save']` every 5 s, on `visibilitychange → hidden` and on `pagehide`; all storage calls are wrapped in try/catch so the game runs without storage. Each system owns its snapshot/restore: `Economy.restore(cash, pileTotal)`, `Customers.ratingHistory / restoreRating`, `Station.snapshot / restore` (unlock, level, pile counts, tray count; items recreated directly in their slots), `Progression.state / restore` (chef levels; then re-places the next unlock pad), `Staff.snapshot / restore` (no welcome card), `Stack.kinds` (re-added through `receive`). Load order: stations → progression → staff → player → stack → economy → rating. A version mismatch ignores the save; future versions add a migration step in `load()`. `reset()` disables saving, removes the key and reloads.

## 14. Dining room (implemented, v1)

Data in `data/dining.ts`. `Dining` owns the area ghost, room group (floor, rug), six `Table`s (`state: locked | free | occupied | dirty`, mesh, ghost, zone, diner, food/plate, cash[]), the expansion pad and one "next table" `PricePad` at a time. `isOffered()` (injected; `staff.has('server')`) gates the expansion pad. `unlock(tablesOwned)` hides the ghost, calls `World.openEastDoor()` (the kitchen's east wall is built in three segments; the middle one is removable) and `World.addWall()` for the room walls with colliders, then unlocks tables (each adds a box collider).

Plates: `ItemKind 'plate'` (an `OtherKind`), created on the table when a diner finishes. Table ring priority: serve → bank one cash bundle → move the plate onto the stack (`takePlate` frees the table; cash does not block seating). Dish tub: mesh + `FloorPad` WASH zone (`stack.take('plate')` → wash animation); collider and zone enabled on unlock. Staff hooks: `platePickups()` (one `PickupPoint` per dirty table, standing on the walkway side) and `tubTarget` (`DropTarget`, never full).

Busboy: `CollectorJob {item, pickups(), drop}`; worker states `idle → toPickup (nearest available) → (repeat while room and more available) → toTarget → unloading (0.15 s/item) → idle`. `Staff` takes a late-bound dining wiring `{open, plates, tub}`; role `requires: 'dining'` resolves through `open()`. World bounds are now explicit (`WORLD.bounds`, east limit 24.8) because the dining room extends past the tree ring.

Diners reuse `Customer` (exported from `Customers.ts`, with a configurable `faceYaw`) and the `.order-bubble` / `.reaction` HUD. Path: spawn → entrance → walkway (`laneX`) at the table's z → seat on the walkway side. Table ring (0.2 s tick) does, in priority: serve the waiting diner from the stack → bank one cash bundle (`Economy.add`) → clear the plate (0.6 s). Outcomes go through `Customers.recordOutcome(stars)` so one rating covers both sections; the arrival interval is `DINING.spawnEvery × (customers.spawnInterval / SHOP.spawnEvery)`. Saved as `dining?: {unlocked, tables}`; seated diners and table contents are transient.

Upgrade menu grouping: rows with the same `card` (one per worker) render as one card with compact `stat` lines (Speed, Carry), each with its own + button. Pass shelf levels (`PASS_LEVELS`: 12 → 18 → 24) live in the Kitchen group; `PassShelf.setLevel` relays items into 6 or 8 columns across up to three boards; saved as `chef.passLevel`.

## 15. Feedback layer and waiter (implemented)

`Comments` (DOM speech bubbles in the HUD layer): `say(speaker, key, urgent?)` picks a line from `data/comments.ts`; global cooldown 2.2 s (urgent bypasses), max two lines per speaker (WeakMap), 3.2 s life, follows `speaker.root`, clamped on screen. Triggers: `Customers.commentOnWait(c, happyFor, maxWait)` (shared by counter and dining; uses one-shot `Customer.flags`) fires `slow` or `outOfStock` (via injected `inStock(kind)`: stack, pass shelf or any tray) at the happy limit and `angry` at 25 % patience left; `walkout` on leaving; `praise` (35 %) on happy serves; diners sitting next to dirty tables fire `dirty` or `noBusboy` (injected `hasBusboy`).

`Alerts`: areas `{name, icon, visible(), troubles()}`; troubles are `{pos, level 0–3, icon}` from `Customers.troubles()` (front customer) and `Dining.troubles()` (waiting diners; dirty tables: level 1 after 6 s, 2 after 20 s). `waitLevel(wait, happyFor, maxWait)` is shared. Chips show the worst level per area; up to four edge arrows for off-screen troubles at level ≥ 2, placed where the ray from the play-area centre leaves an inset rectangle, tip rotated toward the target.

Waiter: `WaiterJob {shelf, requests(), handover}`; `Dining.requests()` yields `TableRequest {order, position (walkway), wait, valid(), serve(obj)}`; serving goes through the same `serveDiner` the player uses. Worker states: `waiting → toShelf (take) → toSpot → handing (valid? serve : returning → put back)`.

## 16. Build and run