# Tamu Tamu — Game Design

Web idle-arcade cooking game. "Tamu" is Swahili for sweet/delicious. Target: mobile browser, portrait, one-thumb play, sessions of 2–10 minutes. Genre baseline: idle arcade (My Mini Mart, Burger Please!) — walk, collect, stack, deliver, spend cash on floor pads to unlock. Differentiator: timed one-recipe workstations fed by gathered ingredients, which adds a juggling decision layer the genre lacks, without adding menus.

## 1. Design pillars

1. **Zero-tap interaction.** All actions are triggered by walking: entering a zone picks up, deposits, serves or pays. No menus, no recipe selection, no confirm dialogs.
2. **Constant visible payoff.** Every 1–3 s something rewarding happens on screen (harvest pop, stack growth, table output bounce, customer bounce, cash burst).
3. **Decisions through movement.** Depth comes from routing and timing across parallel timed tables, not from UI.
4. **Appetite and affection.** Objects are glossy, edible, saturated (stomach); customers are cute and react visibly (heart); the shop can be made pretty (beauty/vanity). No sexualised content.
5. **Honest monetisation.** Ads are optional rewards only. The economy is balanced to feel fair without them. No ad-wall pacing, no misleading ads.

## 2. Psychological basis

| Mechanism | Implementation | Constraint |
|---|---|---|
| Fixed short-interval reward | Harvest, craft, serve each pay out within seconds | Rewards predictable, never gambled |
| Goal gradient | Price pads drain visibly as cash is deposited | Next pad always ≤ ~2 min away early game |
| Zeigarnik / open loop | Next locked area and its price always visible | — |
| Endowment / IKEA effect | Map fills with things the player unlocked | Unlocks persist; no destruction |
| Competence + status (SDT) | Helpers turn gatherer into manager | — |
| Sensory "satisfying" reward | Wobble stacks, pours, slices, bounces | Juice budget per action, 60 fps on mid-range Android |
| Low-load flow | Rhythmic loop, no failure states | Mistakes cost time, never progress |
| Food appeal | Glossy desserts, drinks, baked goods | — |
| Cuteness (baby schema) | Round big-eyed customers, happy bounce | — |

Explicitly excluded: loss-aversion offline caps, forced ads, fake ad creatives, punishing failure.

## 3. Core loop

```mermaid
flowchart LR
  G[Garden source<br/>fruit / cow / flour] -- walk over: harvest --> S[(Player stack<br/>capacity N)]
  S -- stand on ingredient pad: unload --> D[(Drop pad pile<br/>per ingredient)]
  D -- machine idle + full batch --> T[Workstation<br/>1 recipe, timer]
  T -- timer done: output on tray; collect ring --> S
  S -- walk to counter --> C[Customer<br/>icon order]
  C -- pays --> M[Cash pile]
  M -- walk over: collect --> W[(Wallet)]
  W -- stand on pad: drain --> P[Price pad<br/>unlock table / upgrade / helper]
  P --> T
```

Loop length target: 20–40 s per serve early, with 2–4 tables running in parallel by mid-MVP. The interesting play is interleaving: load table A, harvest while it runs, load table B, collect A's output, serve.

## 3a. The tension ladder (macro loop)

The core loop (§3) is minute-to-minute. Over a session the game runs on a second, slower loop, found in playtesting: loadout balancing at the counter ("they want a bun and I have none") is the best tension in the game, and it turns tedious after a while. That arc is the design, repeated on purpose:

```mermaid
flowchart LR
  A[New section opens:<br/>a new kind of problem] --> B[Player handles it by hand:<br/>tension, panic, mastery]
  B --> C[It becomes routine,<br/>then tedious]
  C --> D[Relief is affordable:<br/>staff or upgrade automates it]
  D --> E[Calm, income rises]
  E --> A
```

Rules for every rung:

1. **Each rung is a different kind of problem, not more of the same.** More customers at the same counter is not a rung.
2. **Pressure is chosen, not imposed.** A new section starts small (e.g. two tables) and the player buys more capacity; overreaching can dip the rating, but the dip follows from the player's decision. The rating stays upside-only by design.
3. **Relief is priced by time, not by number.** Automation for a rung becomes affordable roughly when manual play of that rung has turned tedious (target 5–8 min after it opens). Costs live in data and are tuned from playtests.
4. **There is always a manual frontier.** The newest section always has something only the player does, so the player is never a spectator.
5. **Branch where possible.** When two rungs are equally valid, offer both at once and let the player pick the order.

| Rung | New problem (skill tested) | Manual phase | Relief | Status |
|---|---|---|---|---|
| 1. Counter | What to carry: loadout balancing across recipes | Gather, load pads, collect, serve | Gatherer staff (picker, milkman, miller), baker for dough; capstone: server working from the pass shelf | Built |
| 2a. Seated dining | Where to go: routing between tables; dirty plates block seats and take stack slots | Serve at tables, collect cash, carry plates to the tub; starts with 2 tables, buy more | Busboy, then Waiter from the shared pass shelf (expensive) | Built |
| 2b. Drive-through | Speed: cars in a timed queue; small orders, low tips | Hand orders through the window before timers run out | Window attendant | Branch alternative to 2a |
| 3. Disruptions | Coping: supply shocks and peaks (sick cow, rush hour, VIP, tired staff) | Re-route, cover gaps yourself | Staff upgrades, rest areas, backup staff | Later (staff modifiers ready) |

Revised after playtesting: the counter gets a server as the rung's capstone (§4.8), but only working from a pass shelf the player keeps stocked, and only as the next section opens. Each section's relief arrives at the end of that rung, never at the start.

## 3b. Endgame: the verb changes as the player climbs

As the shop grows, the tension shifts from *handling things* to *paying attention*: playtesting showed the player losing rating to problems they could not see while busy in the kitchen. The long-term arc makes that shift the progression itself. The player's verb changes act by act; the hands-on game is never taken away, only joined by higher-level decisions.

| Act | Player is | Verb | Core tension | Signature mini-game / tool |
|---|---|---|---|---|
| 1. Hands (built) | Cook and server | Carry | Loadout balancing; attention across counter and dining | Trouble indicators, customer comments |
| 2. Manager | Shift lead | Assign | Covering gaps during rushes and disruptions | **Rush-hour shift board**: before an announced rush, drag staff cards into slots (counter, dishes, milk run…); the rush plays out; the player jumps in to plug holes |
| 3. Owner | Chain owner | Decide / invest | Which branch is failing, and why | **City map** of branches, each a summarized sim (rating, income); **reviews feed** as the information channel (Act 1's comments aggregated); drop into any branch to play it hands-on; **recipe lab** to discover recipes that roll out to every branch |

Rule: an owner who can step in and save a struggling branch is the fantasy. Every higher layer must route back into the hands-on loop at the moment it matters.

### Feedback layer (built; prerequisite for everything above)
- **Trouble indicators:** status chips under the HUD ("🛎️ Counter 😊 · 🍽️ Dining 😠"): each shows the worst mood in its area and turns orange (getting angry) or pulsing red (about to walk out). Edge arrows: for any problem at "getting angry" or worse that is off-screen, a white disc with the area icon and mood sits at the screen edge and points at it (max 4, most severe first). Problems are the front counter customer, waiting diners, and tables left dirty > 20 s. Test: the player should never lose rating to something they could not see.
- **Customer comments (built):** speech bubbles (rate-limited to one new line every ~2 s, max two per customer; angry lines may interrupt) triggered by the actual cause: slow service ("I've aged a year waiting for this juice"), dirty tables ("Is that… yesterday's plate?"), no busboy hired ("No busboy? Bold choice"), item out of stock, and praise when happy ("Best bun in town! 🍞"). Comments are diagnostics with jokes, not decoration; in Act 3 they become the reviews feed.

### Light gamification (improves the current loop, doesn't replace it)
- **Streak meter:** consecutive happy serves build a tip multiplier; a walkout breaks it. Directly rewards concentration.
- **Rush hours and VIPs:** short announced bursts; occasional golden customers who pay big but are picky.
- **Daily goals:** "Serve 10 smoothies", "No walkouts for 3 minutes".
- **Drive-through (rung 2b):** cars with timers and **combo orders** (juice + bun in one bag), a new loadout puzzle related to the one players already enjoy.

## 3c. Story & adversaries

Growth alone creates tension, but a story needs opposition. The ladder (§3a) stays the gameplay spine; the story is a layer of **chapters** on top, delivered through characters, choice events and the comment/review channel. Test for every adversary: **it must pressure the loop players already enjoy** (attention, loadout, keeping customers happy), never sit beside it as a separate system.

### The rival (main antagonist)
A competitor opens across the street, a smug chain with a shinier sign (working name "Burger Baron"). Mechanically, the rival has a rating; when yours drops below theirs, some customers walk past your counter to them. This gives a face to the rating the player already feels and makes every walkout sting.
- **Escalation by act:** price war (Act 1–2); poaching one of your named staff with a dialogue moment ("Grace has received a better offer…"); fake reviews in the feed (Act 3).
- **Payoff:** buy them out; their shop becomes your second branch, the bridge into Act 3.

### Expenses and the tax officer
A **day-end ledger** (rent, wages, taxes) gives growth real stakes: every hire costs something every day. Constraint: expenses squeeze profit, never drain the player to zero, so idle time is never punishing.
The **tax officer** is a recurring character with dialogue choices: pay, delay (with interest), or "creative accounting" (lower bill now, rising audit risk). An audit is a choice event with consequences, and the entry point to the prison chapter.

### The Sugar Syndicate (extortion events)
A cartoonish protection racket, e.g. cats in pinstripe suits, matching the art style and keeping it comedic. Choice event: **pay / refuse / negotiate**. Refusing risks an "accident" (a machine breaks for a while) or scared customers (a temporary rating dip). Mid-game disruption that fits Act 2's manager role, and a rich source of dialogue and customer comments.

### The prison chapter (optional detour, never a wipe)
Triggered by consequences (e.g. a failed audit after repeated "creative accounting"), never at random.
- **No total loss:** taking away everything the player built is the fastest way to lose them. While the player is away, a manager runs the shop at reduced rating; the player returns to it intact.
- **Prison kitchen:** the same core loop under new constraints: commissary bread, a kettle, instant noodles; **noodle packets are the currency**; trade with inmates who want specific combinations. Goal: earn parole (or a cleverer way out) by building a noodle economy behind bars. Satisfies the ladder rule "a different kind of problem", and is the kind of story players retell.

### Starting over abroad (the prestige loop)
A new location with new ingredients and recipes (e.g. a coastal town: seafood, spices), framed as a fresh start, a voluntary "move abroad" or a post-prison new chapter. Permanent multipliers carry over; the player returns home stronger to finish the chain.

### Dialogue
Dialogue choices appear only at story beats (rival moves, tax officer, syndicate, staff poaching, parole), as 2–3 options with visible trade-offs, so they stay special and never interrupt the core loop.

### Deliberately excluded
- **Selling illegal substances:** clashes with the cozy art direction and would push the age rating up; the prison noodle economy already gives the "underground" flavour.
- **Hard resets as punishment:** consequences cost time and money, never the shop.

### Sequencing
The feedback layer comes first, because every adversary speaks through it: the rival's fake reviews, syndicate threats and tax reminders all surface as comments and indicators. Then: rival (with the city map in mind), ledger and tax officer, syndicate events, prison chapter, move abroad.

## 4. Systems

### 4.1 Ingredient sources
Fixed garden objects producing one ingredient type on a regen timer (e.g. fruit tree drops fruit every 2 s up to a pile cap of 6). Harvest on proximity, one item per tick into the stack. Each source has a distinct harvest animation (fruit drop, milk bucket fill, flour puff). MVP set: fruit, milk, flour.

### 4.2 Player stack
Items carried as a visible tower on the chef's back with spring-damped wobble. Constraint: **capacity only** (upgradeable, MVP start 6). Ordering does not matter — drop pads pull their ingredient from anywhere in the stack. (LIFO ordering was considered and rejected: with multiple ingredient types it becomes friction, not a puzzle.)

### 4.3 Workstations
One table = one fixed recipe. Each ingredient of the recipe has its own **drop pad** on the floor in front of the table, painted with that ingredient's icon and a live count (e.g. 🍊 3/6). Standing on a pad unloads matching items from the stack; they pile up visibly on the pad up to `pileCap` (6 at level 1, 12 at level 4). Pads only accept their own ingredient, so where things go is always explicit. Whenever the machine is idle, its tray has room and every pile holds a full batch, it pulls the batch off the piles and starts the craft timer. Finished items appear on the tray; a ring beside the tray hands them to the player (max K outputs on the tray, then the machine idles).

Signage is in the world, not on the screen: a camera-facing round badge above the table shows the product and level stars, and a thin progress bar shows while crafting. No DOM pop-ups for stations, so nothing covers the play area.

Recipe tiers:

| Tier | Inputs | Example | Craft time | Value |
|---|---|---|---|---|
| 1 | 1 raw | fruit → juice | 3 s | 5 |
| 2 | 2 raw | fruit + milk → smoothie | 6 s | 15 |
| 3 | intermediate + raw | flour + milk → dough; dough → bun | 5 s + 8 s | 40 |

Value roughly scales with total input count × total time, with a premium for intermediates to reward multi-step chains.

### 4.4 Customers
Spawn at the shop entrance, queue at the counter, show an order bubble with one product icon. Served when the player stands at the counter carrying the product. Pay into a cash pile on the counter. Mood: happy while wait < threshold; sad face after; leave after max wait (no penalty beyond lost sale). Happy-serve triggers a bounce and larger tip.

### 4.5 Economy and unlocks
Cash is physical (bundles to collect), then spent on floor **price pads** by standing on them. A pad arms after 0.35 s (so walking across one doesn't buy it), then drains the wallet in ~24 ticks regardless of price, with a coin flying per tick. Partial payments are kept.

**Unlocks happen in the world; upgrades happen in a menu.** Unlocks are spatial (a new table appears where you paid), so walking to the spot is the reward. Upgrades are not tied to one place, and as floor pads they cluttered the kitchen, so they moved to a menu. This is the one deliberate exception to the zero-tap pillar.

- **Next unlock (floor)** — exactly one price pad at a time, in a fixed order: blender (40) → mixer (120) → oven (160). Every locked station shows a grey dashed footprint (🔒 + its product) where it will appear, so upcoming goals are visible; the active unlock pad sits in front of its footprint.
- **Upgrade menu** — a ⬆️ button (bottom right) opens a bottom sheet. *Chef*: Backpack (carry 6 → 8 → 10 → 12 for 30, 70, 140) and Running shoes (walk speed 100% → 112% → 125% → 140% for 40, 90, 170). *Kitchen*: each unlocked station, 4 levels (faster crafting, bigger tray, bigger drop piles; juicer 35, 80, 160). Each row shows level pips, the next level's effect and the price; Buy is disabled when unaffordable.
- **Notification** — the button carries a red badge with the number of affordable upgrades and wiggles when it is non-zero; a toast ("Upgrade available!") appears when the count rises.

Customers only order products of unlocked stations, so the menu grows with the shop. Pacing targets: first unlock within ~2 min of play.

### 4.6 Putting things down
Per-station drop pads (4.3) solve "stuck carrying the wrong items" for anything a station uses. For everything else there is a **trash bin** by the kitchen door; its pad discards the top item. (A pantry shelf with DROP/TAKE pads was tried and removed: drop pads at each station are clearer.)

### 4.7 Shop rating (implemented early)
Every outcome records stars: happy serve 5, meh serve 4, upset serve 2, walk-out 1. Rating = mean of the last 12 outcomes, seeded at 4.0, shown in the HUD. Rating scales the arrival interval linearly from 1.5× base at 1 star to 0.65× at 5 stars. Upside only: a poor rating means a quieter shop, never a loss.

### 4.8 Staff
Staff are smart within one job, never smart in general: they remove tedium, not decisions. Fully autonomous helpers would play the juggling for the player; single-table helpers felt broken once a second table used the same ingredient.

| Role | Carries | From → to | Appears when | Hire |
|---|---|---|---|---|
| 🍊 Orange picker | oranges | tree → emptiest orange pad (juicer, blender) | start | 60 |
| 🥛 Milkman | milk | cow → emptiest milk pad (blender, mixer) | blender unlocked | 90 |
| 🌾 Miller | flour | windmill → mixer pad | mixer unlocked | 140 |
| 🍞 Baker | dough | mixer tray → oven pad | oven unlocked | 200 |
| 🛎️ Server | finished products | pass shelf → front customer | oven unlocked | 450 |
| 🧽 Busboy | dirty plates | nearest dirty tables → dish tub | dining room open | 300 |
| 🤵 Waiter | finished products | shared pass shelf → longest-waiting diner | dining room open | 650 |

Hiring happens in the menu's **Staff** section; each worker gets a random English first name (no repeats), a role-specific look (straw hat, blue cap, bandana, toque), a floating name tag, and a **"You hired Emma! Welcome, Emma the milkman."** card with a flavour line. One of each role for now. Each worker has speed and carry upgrades (3 levels each).

**The server is the capstone of the counter rung.** Playtesting showed counter serving doesn't get boring, it gets monotonous once most upgrades are bought: that is the relief moment. Three conditions keep it from flattening the game: (1) gated late and expensive (after the oven, 450); (2) hiring it should coincide with the next section opening, so the manual frontier moves rather than disappears (expansion pad: next build); (3) it is worse than the player: it serves only from the **pass shelf** behind the counter, walks shelf → counter for every order, and takes 0.6 s to hand over. The player stocks the shelf from the 🛎️ PASS pad (finished products only, 12 slots), so loadout balancing survives as *stocking the right mix*, and jumping in at the counter still beats the server during a rush.

Still player-only: collecting sellable products from trays and banking cash. Staff are priced above the next unlock so the player still feels stretched until about the oven; tune after playtests.

**Planned (architecture ready, not built):** reassigning workers to other positions; conditions such as tiredness or sickness reducing speed or pausing work; second hires of a role with target claiming so two runners don't chase the same pad.

### 4.9 Dining room
Offered once a counter server is on staff: a green 🍽️ expansion pad (500) appears in the kitchen by the east wall, and a grey dashed footprint shows the room's area beforehand. Paying opens a door in the kitchen's east wall and builds the room: 11 × 14 m wooden floor, rug, low walls with a street entrance, and **two tables**. Four more table spots are bought one at a time from floor pads (150, 220, 300, 400), so the player sets the pressure. Layout (revised after playtesting, the first room was cramped): two columns of tables either side of a wide central walkway, about 3.6 m between rows, and table colliders cover only the tabletop so the chef never snags on stools.

Diners arrive from the street (arrival interval scales with the shop rating, only when a clean table is free), walk up the central walkway and sit facing it. Each shows an order bubble with a patience ring (happy < 16 s, leave at 45 s). Serving: stand in the table's ring carrying the order. They eat for 3.5 s, then leave cash on the table (1.5× the counter price, +30% tip if happy) and a **dirty plate**.

**Plates are items.** In the table's ring the player first banks any cash, then picks up the plate onto the stack (taking a slot, competing with food). Plates are washed at the **dish tub** in the front-right corner (🫧 WASH pad), or binned. The table can seat a new diner as soon as the plate is gone; uncollected cash stays and piles up until the player sweeps it.

**Busboy** (🧽, 300, appears once the dining room is open): collects plates from the nearest dirty tables, stacking up to 4/6/8 on his head, and washes them at the tub. He leaves cash for the player, and the player still serves tables. **Waiter** (🤵, 650): serves seated diners from the **same pass shelf** as the counter server, longest-waiting first, with a 0.6 s handover; if the player serves that diner first, the waiter returns the item to the shelf. With both servers hired, stocking the shelf with the right mix is the player's main job (shelf upgrades are the release valve; a second pass in the dining room is a possible later expansion).

### 4.10 Saving
Progress saves to the device automatically every 5 s and when the page is hidden: cash (wallet and unbanked pile), rating history, pass shelf contents and shelf level, dining room state (unlocked, tables owned), unlocked stations with levels, drop-pad piles and tray contents, chef upgrades, the carried stack, staff (names, roles, levels) and the chef's position. Not saved: customers in the queue, garden piles, items in flight, what staff carry. "Start over" in the upgrade menu (tap twice) erases the save.

## 5. Scope

```mermaid
flowchart TB
  subgraph MVP["MVP — validates: is juggling timed tables fun?"]
    m1[Garden: fruit, milk, flour]
    m2[Stack with capacity + wobble]
    m3[Tables: juice, smoothie, dough→bun]
    m4[Customers: icon orders, happy/sad mood]
    m5[Cash piles + price pads]
    m6[One helper]
  end
  subgraph V2["v2"]
    v1[Shop star rating → customer arrival rate]
    v2[More recipes and intermediates: cakes, cream]
    v3[More helpers, table upgrades speed/capacity]
  end
  subgraph LATER["Later"]
    l1[Quality vs speed upgrade branches]
    l2[VIPs, named regulars]
    l3[Decoration with small multipliers]
    l4[Mystery table: discoverable secret recipes]
    l5[New locations / prestige]
  end
  MVP --> V2 --> LATER
```

Rule: nothing from v2/later enters until the MVP question is answered yes. If the MVP is not fun, adding systems will not fix it.

## 6. Planned extensions (design notes)

**Star rating (v2).** Rating rises from fast serves, fresh outputs, and fulfilled variety; drives arrival rate and tip size. Upside-only: a low rating means a quieter shop, never failure. Acts as the economy's demand regulator so customer flow is earned, not arbitrary.

**Quality vs speed (later).** Table upgrade branches: faster cycle vs premium output (higher value, longer time, customers wait longer). Real throughput/value trade-off.

**Mystery table (late game).** Accepts any combination; valid combos reveal secret recipes. Curiosity and shareability; not in MVP.

## 7. Art direction

Low-poly, flat/toon materials, bright saturated palette, isometric orthographic camera (pitch 50°, yaw 45°), one soft shadow-casting sun plus hemisphere fill. Food glossy (lower roughness than environment). MVP uses primitives only. Asset path afterwards: Kenney Food Kit / UI Pack (CC0), KayKit Restaurant Bits, Quaternius; Meshy image-to-3D for hero foods and customers using a fixed style prompt and 2D concept references, decimated and compressed with gltf-transform. Font: Fredoka.

## 8. Open questions

- **Game over screen: deferred.** Current stance: no failure state, per the "mistakes cost time, never progress" pillar. A *session summary* (served, earned, rating change) shown on pause or return is the likely replacement. Revisit if playtests show the game lacks tension.
- Portrait-only, or support landscape on desktop?
- Customer species: one creature type with colour variants, or several?
- Monetisation: decide only after retention data; MVP has none.
