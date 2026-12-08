# Tamu Tamu

Web idle-arcade cooking game. Gather ingredients in the garden, load timed workstations (one recipe per table), serve cute customers, spend cash on floor pads to unlock more.

Stack: Vite + TypeScript + Three.js (no React; HUD is plain HTML/CSS over the canvas).

## Run

```bash
npm install
npm run dev      # also prints a LAN URL; open it on your phone (same Wi-Fi)
npm run build    # type-check + production build into dist/
```

## Deploy (Cloudflare)

The game is a static site: `npm run build` writes everything to `dist/`, and `wrangler.jsonc` deploys that folder as a Cloudflare Worker with static assets (no server code). `public/_headers` caches the hashed files in `dist/assets/` for a year and makes `index.html` always revalidate, so new versions show up immediately.

**Option A, Git integration (recommended):** in the Cloudflare dashboard go to Workers & Pages → Create → Import a repository, pick `gabrielIV/tamtam`, and set:

| Setting | Value |
|---|---|
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Root directory | `/` |

Every push to `main` then builds and deploys automatically, and pull requests get preview URLs.

**Option B, from your machine:**

```bash
npx wrangler login   # once
npm run deploy       # build + upload
```

`npm run cf:dev` serves the built site locally through Wrangler, to check headers and routing before deploying.

Saves live in each player's browser (localStorage), keyed to the domain: moving to a new domain starts players fresh.

Controls: drag anywhere (touch or mouse) for the floating joystick, or WASD / arrow keys.

## Docs

- [docs/design.md](docs/design.md) — pillars, psychology, core loop, systems, scope (MVP / v2 / later)
- [docs/architecture.md](docs/architecture.md) — modules, frame order, camera maths, rendering and collision conventions, planned systems

## Layout

```
src/
  main.ts           wiring + frame loop
  style.css         HUD, joystick
  game/
    config.ts       palette and all tuning values
    Engine.ts       renderer, ortho camera (isometric), lights, loop, follow cam
    Input.ts        floating joystick + keyboard -> screen-space vector
    World.ts        ground, garden beds, tiled kitchen, walls (colliders), instanced trees
    Player.ts       primitive-built chef, camera-relative movement, waddle animation, wall collision
    Zones.ts        proximity zones (the only interaction primitive) + ground rings
    Tweens.ts       arc / pop / generic tweens
    Items.ts        item meshes per kind (shared geometry + materials)
    Source.ts       garden producers: model, animated idle, regenerating pile
    Stack.ts        carry tower on the chef's back, capacity, spring wobble
    Economy.ts      wallet, cash pile, pay()/spend() for pads
    Customers.ts    arrivals, queue, orders, patience, serving, reactions
    PricePad.ts     floor pad that drains the wallet; partial payments kept; re-priceable
    Progression.ts  unlock sequence pads, upgrade options + buy(), hiring helpers
    UpgradeMenu.ts  upgrade button, badge, toast, bottom-sheet menu
    HireCard.ts     "You hired …!" welcome card
    Alerts.ts       area status chips + edge arrows to off-screen trouble
    Comments.ts     customer speech bubbles (rate-limited)
    Dining.ts       dining room: expansion, tables, diners, cash on tables, dirty plates
    PassShelf.ts    shelf behind the counter + PASS pad; server serves from it
    SaveSystem.ts   versioned localStorage save/load, autosave, reset
    staff/
      Staff.ts      roster: hire, default jobs, assign(), upgrade costs
      Worker.ts     identity + stats + modifiers (tired/sick later) + job state machine
      jobs.ts       Job / PickupPoint / DropTarget abstractions and adapters
      nav.ts        path planning (door waypoints today)
      looks.ts      per-role body and hat
    TrashBin.ts     bin + pad that discards the top stack item
    Signs.ts        canvas-texture floor pads, camera-facing badges, progress bars
    Station.ts      workstation: buffer, craft timer, output tray, machine model, HUD bubble, unlock/level API
  data/
    items.ts        item kinds (ingredients + products), icons, stack heights, sources
    stations.ts     recipes, station placement, per-level stats and costs
    progression.ts  unlock order, backpack and speed levels
    staff.ts        roles, hire costs, level tables, names
    dining.ts       dining room layout, table costs, diner tuning
    comments.ts     customer lines per cause
```

Debug: append `?debug` to the URL to expose `window.__game` (player, stack, sources, stations, economy, customers, bin, progression, upgradeMenu, staff, saves, pass, dining, createItemMesh, engine) for testing.

## MVP roadmap

- [x] Scene, camera, lighting, movement, collisions
- [x] Ingredient sources in garden (orange tree, cow, windmill) with regenerating piles
- [x] Carry stack on the player's back (capacity 6, spring wobble, MAX bubble)
- [x] Workstations: juice, smoothie, dough -> bun (oven). One floor drop pad per ingredient where items pile up; the machine pulls batches from the piles; collection ring by the tray; world-space product badge with level stars and progress bar (no DOM pop-ups); unlock + 4-level upgrade API
- [x] Customers queue outside the serving counter, order by icon, patience ring (happy → meh → upset, leave at 40 s); happy serves tip +20%
- [x] Cash bundles pile beside the counter; walk over to bank into the wallet HUD
- [x] Trash bin by the door for discarding the top item
- [x] Shop star rating (mean of last 12 outcomes) shown in HUD; higher rating = customers arrive more often
- [x] Unlock price pads on the floor (hold to pay, partial payments kept), one at a time: blender 40 → mixer 120 → oven 160. Locked equipment shows a grey dashed footprint where it will appear
- [x] Upgrade menu (⬆️ button, or U key) with a badge counting affordable upgrades and a toast when that count rises: Backpack 6 → 12, Running shoes 100% → 140%, and every unlocked station (4 levels)
- [x] Server (after the oven, 450): serves the counter queue from the pass shelf; player stocks the shelf from the 🛎️ PASS pad
- [x] Upgrade menu: one card per worker with Speed / Carry + buttons; Pass shelf capacity 12 → 18 → 24
- [x] Dining room: expansion pad (500) after hiring the server; door through the kitchen's east wall; roomy layout with a central walkway; 2 tables + 4 more via floor pads; diners order at tables, eat, leave cash (1.5×) and a dirty plate; plates are carried to the dish tub (WASH pad)
- [x] Busboy (300, after the dining room opens): collects plates from the nearest dirty tables, stacks them on his head, washes them at the tub
- [x] Feedback layer: area status chips (Counter / Dining), edge-of-screen arrows to off-screen trouble, customer speech bubbles (slow, angry, walkout, out of stock, dirty tables, no busboy, praise)
- [x] Waiter (650, after the dining room opens): serves seated diners from the shared pass shelf
- [x] Save to the device (autosave every 5 s and on hide); Start over in the upgrade menu
- [x] Named staff, hired from the menu's Staff section with a "You hired …!" welcome card and a name tag: Orange picker, Milkman, Miller (garden → emptiest matching pad), Baker (dough: mixer tray → oven pad). Each role appears once its station is unlocked; per-worker speed and carry upgrades
- [x] Bigger drop pads (1.45 m, 0.8 m radius) and collection rings (0.85 m radius)

## Next (see docs/design.md §3a tension ladder, §3b endgame, §3c story & adversaries)

1. Streak meter, rush hours and VIPs, daily goals; drive-through with combo orders
2. Rival shop, day-end ledger and tax officer, Sugar Syndicate events, optional prison chapter, move abroad (prestige)
3. Disruptions via staff modifiers (tired, sick); Act 2 rush-hour shift board; Act 3 city map, reviews feed, recipe lab
