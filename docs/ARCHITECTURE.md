# Harborfall: Architecture

Status: approved (Phase 0 gate, 2026-11-10).

This document says how the game is put together: the layers, the folders, the shape of the data, and how it will be tested. `SPEC.md` says what the rules are.

## 1. The big idea

The game is three layers that only talk in one direction.

```
   UI  (menus, HUD, mouse and keyboard)
    |  sends commands: "place a sawmill at 12,30"
    v
   Simulation  (all the rules, no screen, no browser)
    ^
    |  reads the game state, never changes it
   Renderer  (draws the island on the canvas)
```

- The **simulation** is the game. It can run with no screen at all, which is how the tests and the bot use it.
- The **renderer** looks at the simulation's state and draws it. It never changes anything.
- The **UI** turns your clicks into commands and shows numbers from the state. It never changes the state directly.

If you later move to a real engine, you keep the simulation and the data files and rebuild only the renderer and UI.

## 2. Rules that keep the layers honest

1. Files in `src/sim/` may not use anything from the browser (no `window`, `document`, canvas, `fetch`) and nothing from Node (no file access). They receive the data files as plain objects. A test scans the folder to enforce this.
2. The simulation changes only through **commands** and **ticks**. There is no other way in.
3. The same data, the same seed and the same commands always give the same result. The simulation never uses the clock or the built-in random function.
4. No game number is written in code. Costs, times, rates, sizes and limits come from `data/`.
5. No frameworks, no build step, no runtime dependencies. The only tool needed is Node, for tests, the bot and a tiny local web server.

## 3. Folder structure

```
Harborfall/
  index.html              The page. Holds the canvas and the panels.
  ui.css                  How the panels look.
  package.json            Names the commands: test, start, bot, map. No dependencies.
  serve.mjs               Tiny local web server so the browser can load the game.
  start-game.bat          Double-click on Windows to start the server and open the game.
  start-game.command      The same for a Mac.

  data/                   ALL game rules. Edit these to tune the game.
    config.json           Tick rate, start resources, economy, win target.
    goods.json            The goods.
    buildings.json        Every building: cost, upkeep, size, rules, production.
    population.json       Tiers: capacity, needs, taxes, upgrade.
    map.json              Map size, seed, terrain types, generation targets.

  src/
    sim/                  The simulation. No browser code, no Node code.
      index.js            The public face: createGame, step, execute, queries.
      rules.js            Turns the data files into the rules the game runs on.
      validate.js         Checks the data files for mistakes at startup.
      state.js            Builds the starting game state.
      rng.js              Seeded random numbers.
      mapgen.js           Generates the island from the seed.
      grid.js             Tile helpers: neighbours, distance, footprints.
      buildings.js        Adds, removes and finds buildings.
      placement.js        Can this building go here? Returns yes or a reason.
      roads.js            Works out which buildings connect to a warehouse.
      refresh.js          Recalculates connections, storage and coverage after a change.
      production.js       Producer cycles: take inputs, work, deliver.
      population.js       Market coverage, buying goods, moving in and out, upgrades.
      economy.js          Taxes, base income, upkeep, paying costs, refunds.
      commands.js         Applies a command: place, road, demolish, upgrade, close, reopen, trade.
      trade.js            The harbour's ship: its timer, the standing orders, and each call.
      carts.js            Carts: yards, the way to the nearest warehouse, trips, and loading.
      win.js              The win check.
      summary.js          The numbers the HUD, bot and reports read.
      save.js             Turns a game into plain data and back, and refuses a save that cannot be trusted.
      undo.js             Remembers how to take back the last command, and does it.

    render/               Drawing. Reads state, never changes it.
      iso.js              Tile to world math and back, box outlines, draw order. Pure math.
      camera.js           Pan, zoom, world to screen and back, what is visible. Pure math.
      pick.js             What is under a screen point: ground tile and building. Pure math.
      visuals.js          Each building's color, height and label, from the data files.
      renderer.js         Puts a frame together: water, ground, roads, buildings, people, outlines, marks.
      life.js             Where the walkers, carts and boats are. Decoration that follows the game. Pure.
      effects.js          Notices buildings appearing and going, for the dust. Pure.
      daylight.js         How much night there is at a moment of game time. Pure.
      art/                The drawings. Every one is code. There are no image files.
        kit.js            Drawing tools in "building space": walls, pitched roofs, posts, color mixing.
        buildings.js      One drawing per building look, picked by the `art` name in the data.
        terrain.js        Ground, shoreline, trees, water glints and joined-up roads.
        box.js            The plain box used when a building has no drawing.
        icon.js           The small building pictures on the build menu.
        sprites.js        Keeps each building look as a ready-made picture.
        actors.js         Draws the walkers, carts and boats.
        dust.js           Draws the puffs of dust.

    ui/                   Input and panels.
      gameUi.js           The controller: active tool, selection, clicks into commands.
      cameraControls.js   Mouse and keyboard control of the camera. Passes pointer events on.
      tools.js            What a build, road or demolish click would do. Pure, tested in Node.
      text.js             Every sentence the player reads, built from the data. Pure.
      panelModel.js       What the info panel says about a building. Pure.
      advice.js           The tip line: what is short, traced to its root. Pure.
      titleModel.js       What the title screen says and offers. Pure.
      titleScreen.js      Shows the title screen and reports the choice.
      soundControls.js    The speaker button and the volume slider.
      guide.js            Which step of the first-game guide the player is on. Pure.
      guidePanel.js       The guide's small panel.
      hud.js              Coins and income, goods, population, clock.
      buildMenu.js        The tool buttons and the hint strip above them.
      infoPanel.js        Shows a panel model, reports button presses.
      speedControls.js    Pause, 1x, 2x, 4x, and their keys.
      winScreen.js        The win message.
      dom.js              Two small helpers for making page elements.
      icons.js            The small icons for goods, people, coins and tools.

    audio/                The sounds, made from numbers. No browser code.
      synth.js            Turns a recipe into a list of samples. Also makes the looping sea.
      sounds.js           The recipes: which tones and noise make up each sound.

    platform/             The only place that touches the outside world.
      loadData.browser.js Loads the JSON files in the browser.
      loadData.node.js    Loads the JSON files in Node.
      loop.js             Fixed-tick loop and speed control.
      saveStore.js        Keeps one saved game in a storage box that is handed to it.
      audio.js            Plays sounds through a sound system that is handed to it.
      soundSettings.js    Remembers the volume and whether sound is off.
      flagStore.js        Remembers one yes-or-no choice, such as "the guide is hidden".

    main.js               Browser start-up: load data, title screen, pick the game, wire layers, autosave.

  tools/
    print-map.mjs         Prints the island as text, to check it without a browser.
    bot.mjs               Plays a full game headless and prints a report.
    tune.mjs              Plays several games with changed numbers, to compare them.
    pace.mjs              Estimates a person's time to win by adding human delays to the bot.
    ui-playthrough.js     Plays a whole game through the real UI, in the browser.
    ui-monkey.js          Throws thousands of random clicks, drags and keys at the UI.
    browser-checks.mjs    Runs the two above in a browser with no window, for every build order, and says pass or fail.
    compare-games.js      Compares two games and names where they differ. Pure, so it is tested in Node.
    bot/
      bot.js              Follows a build order, waits when it cannot afford a step.
      planner.js          Picks building sites and road routes.
      orders/             Build orders as JSON: standard, careless, bread-first, artisans, merchant, and one per scenario.
      paces.json          How fast a person acts: brisk, typical, slow. These are guesses.

  tests/                  One file per system. Run with: node --test
    helpers.js            A small hand-drawn test island and shortcuts.
    scenario.js           A scripted mini-city that runs the whole chain.

  docs/
    HANDOFF.md            Start here when picking the project up.
    ROADMAP.md            What could come next.
    BRIEF.md              The original brief.
    SPEC.md  ARCHITECTURE.md  DECISIONS.md  TESTLOG.md  PLAYTEST.md  FINAL_REPORT.md
    screenshots/          Pictures from each phase.

  README.md               The front page.
  CLAUDE.md               Standing instructions for an AI helper.
```

The UI is built from ordinary page elements placed over the canvas, not drawn inside the canvas. This is far less work and reads better. The cost is that the UI does not carry over to a game engine. It would be rebuilt there in any case.

## 4. The simulation's public face

Everything outside `src/sim/` uses only these.

| Function | What it does |
|---|---|
| `createGame(data, options)` | Takes the five data files as objects. Returns a game, `{ rules, state }`, with the map generated and the free warehouse placed. `options.map` supplies a hand-made map instead of a generated one. |
| `step(game)` | Advances the game by exactly one tick. |
| `execute(game, command)` | Applies one command right away. Returns `{ ok: true }` or `{ ok: false, reason }`. |
| `canPlace(game, building, x, y)` | Checks a placement, site and cost, without doing it. Used for the green and red preview. |
| `siteReason(game, building, x, y)` | Checks the site only, ignoring cost. |
| `canUpgrade(game, buildingId)` | Checks an upgrade without doing it. |
| `getSummary(game)` | Totals for the HUD: coins, income per minute, goods, storage limit, Farmers, Workers, win progress. |
| `buildingAt(game, x, y)`, `buildingById(game, id)` | Look up a building, for the info panel. |

A game has two parts. `game.rules` is built from the data files and is locked, so nothing can change it. `game.state` is everything that changes during play.

### Commands

| Command | Fields |
|---|---|
| `place` | `building`, `x`, `y` (top-left tile of the building) |
| `road` | `tiles` (a list of `[x, y]`). Places as many as valid and affordable, in order. Tiles that are already road are skipped for free. |
| `demolish` | `x`, `y` |
| `upgrade` | `id` (a house) |
| `close`, `reopen` | `id` (a producer). Added in Phase 16: section 19. |
| `trade` | `good`, `mode` (`sell`, `buy` or `off`), `level` (0 to 999). Added in Phase 18: section 21. |
| `undo` | none. Added in Phase 11: section 14. |

A command looks like `{ action: "place", building: "sawmill", x: 12, y: 30 }`. A failed command changes nothing.

Failure reasons are short fixed codes. The UI turns each code into a sentence.

| Where | Codes |
|---|---|
| Placing | `out_of_bounds`, `not_buildable`, `blocked`, `needs_forest`, `needs_coast`, `needs_fertile`, `unknown_building` |
| Paying | `not_enough_coins`, `not_enough_goods` |
| Demolishing | `nothing_here`, `last_warehouse`, `out_of_bounds` |
| Upgrading | `not_a_house`, `max_tier`, `house_not_full`, `no_market`, `needs_unmet`, `no_bread` |
| Closing | `not_a_producer`, `already_closed`, `not_closed` |
| Trade orders | `no_harbor`, `not_tradable`, `no_change`, `bad_command` |
| Any | `unknown_command`, `bad_command` |

The `needs_...` and `no_...` codes are built from the terrain or good named in the data files, so a new placement rule or need gets its own code with no code change.

### What happens in one tick, in order

1. The tick counter goes up by one.
2. Producers advance their cycles, oldest building first, putting what they make in their yards. If the town is short of staff, this step is skipped on some ticks (section 18).
3. Carts move, load and unload, and idle carts set out (section 22).
4. Houses buy goods, then residents move in or out, oldest house first.
5. The trade ship calls, when it is due (section 21).
6. Income is settled, when the 6 second interval is due.
7. The win check runs.

The order is fixed so results are repeatable.

Road connections, storage room and market coverage are not recalculated every tick. They are recalculated at once whenever a command adds or removes a building or road, so they are always correct, even while the game is paused.

## 5. The data model

### Game state

`game.state` is one plain object. It holds only numbers, text, lists and simple objects, so it can be saved, copied or moved to another engine later. A test proves this: a copy made through JSON carries on exactly like the original.

| Field | Meaning |
|---|---|
| `tick` | Ticks since the start |
| `coinsMilli` | Coins, stored in whole thousandths so rounding never drifts. 500 coins is 500000. |
| `goods` | Amount of each good in the stockpile, whole numbers |
| `storageCap` | Current limit per good (100 x number of warehouses) |
| `map.width`, `map.height` | 64, 64 |
| `map.terrain` | One terrain code per tile, row by row |
| `map.start` | Where the free warehouse was placed |
| `roads` | One flag per tile: road or not |
| `occupancy` | One number per tile: the id of the building on it, or 0 |
| `buildings` | List of buildings, in the order they were built |
| `nextId` | The id the next building will get |
| `incomeTimer` | Ticks since the last income settlement |
| `lastIncome` | The breakdown of the last settlement, for the HUD |
| `won`, `wonAtTick` | Win flag and when it happened |

### A building

| Field | Meaning |
|---|---|
| `id` | Unique number, never reused |
| `type` | Key into `buildings.json`, for example `sawmill` |
| `x`, `y` | Top-left tile |
| `connected` | Linked by road to a warehouse |
| `free` | True only for the free starting building. It gives no refund. |
| `production` | Producers only: `status`, `active` (a cycle is under way), `progress` in ticks |
| `house` | Houses only: `tier`, `residents`, `served`, per-need `hunger` counter and `met` flag, `growTimer` and `declineTimer` for moving in and out |

### The data files

Each file is described by the notes inside it (keys starting with `_`). In short:

| File | Shape |
|---|---|
| `config.json` | `ticksPerSecond`, `speeds`, `start` (coins, goods, free buildings), `economy` (income interval, base income, refund ratio), `win` (tier, residents) |
| `goods.json` | One entry per good: `name`, `color` |
| `buildings.json` | One entry per building: `name`, `category`, `size`, `cost` (coins, goods), `upkeepPerMinute`, `requiresRoad`, then optional `placement`, `production`, `storagePerGood`, `housing`, `market`, `visual` |
| `population.json` | Growth and decline intervals, `minResidents`, and `tiers`, each with `capacity`, `taxPerResidentPerMinute`, `needs`, optional `upgrade` (to, cost) |
| `map.json` | `width`, `height`, `seed`, `terrain` types, `generation` settings (land, forest and fertile shares, coast roughness, patch size), `guarantees` |

Adding a new producer, such as a second kind of farm, needs only a new entry in `buildings.json` and a new good in `goods.json`. A test proves this by adding a quarry that makes stone, using data alone. Adding a new kind of rule, such as a building that needs workers, needs code.

`validate.js` checks the files when the game starts: every good named in a cost, input, output or need must exist, every tier named must exist, and numbers must be in a sensible range. A typo gives a clear message instead of a strange bug.

## 6. Time and the frame loop

- The simulation moves only in ticks of 1/10 second.
- The browser draws as fast as the screen refreshes. Each frame, the loop measures how much real time passed, multiplies by the speed (0, 1, 2 or 4), and runs that many ticks.
- If the browser tab stalls, the loop runs at most a fixed number of catch-up ticks per frame, so the game never freezes trying to catch up.
- Headless runs call `step` in a plain loop as fast as the computer allows. A 40 minute game is 24,000 ticks and should take well under a few seconds.

## 7. Rendering approach

- Classic 2:1 isometric diamonds. A tile is 64 x 32 pixels at zoom 1.
- Tiles and buildings are drawn back to front so nearer things cover farther things.
- Each building's data names a drawing (`visual.art`), a main color and a height. The drawing is a small piece of code in `src/render/art/buildings.js` that builds the shape from walls and roofs. A building with no drawing, or an unknown name, is shown as a plain colored box, so a new building in the data works before it has art.
- The drawings are tested without a browser: `tests/art.test.js` gives them a stand-in canvas that records what was drawn.
- Tile picking gives two answers for a screen point: the ground tile under it, and the building the pointer is over. A point on a drawn box counts as that building, even though the ground tile behind the box is a different one. Where two boxes overlap on screen, the nearer one wins. Phase 0 planned to accept wrong picks on roofs. That turned out to be easy to do properly, so it was.
- `iso.js`, `camera.js`, `pick.js` and `visuals.js` are pure math with no canvas, so they are tested in Node. `renderer.js` is checked by eye in the browser.
- The renderer draws in world pixels and lets the canvas apply pan and zoom.
- Almost everything is prepared once and reused, because drawing thousands of small shapes on every frame was measured as far too slow:
  - The ground and the forest never change, so they are painted once into a large hidden picture, and each frame shows that picture. A second, small copy is used when zoomed far out. The large picture uses about 80 MB of memory on a sharp screen and the small one about 9 MB.
  - Each look of each building is drawn once into its own small picture. A farm has six looks, one per stage of its crop. A finished town needs about ten pictures in all. They are redrawn sharper when the player zooms in.
  - Road shapes are rebuilt only when something is built or removed.
  - The water's color is the page background behind the canvas. Only the glints are drawn each frame.
  - Smoke and sawdust are the only building parts drawn fresh each frame.
  - Pictures are shown with the browser's cheapest smoothing. The next level up was measured at over twenty times the cost whenever a building's picture is shown smaller than it was drawn. Building pictures come in five sizes, so one is never shown at less than half its size.
- Walkers, carts and boats are worked out by `life.js` from the game's state and clock, and drawn in the same far-to-near order as the buildings and trees, so a person behind a house is hidden by it. `life.js` has no canvas code and imports nothing. It reads the game and never changes it. It has its own repeatable random source, so the same game always shows the same life. A test runs a game with it and a game without and requires them to end identical.
- Buildings are drawn far to near. Trees within two tiles of a building are drawn in order with the buildings, so a tree in front of a house covers it. All other trees are part of the ground picture.
- While a building or road is being placed, buildings are drawn see-through.
- `http://localhost:5173/?demo` shows a finished town built by the bot, so the building shapes can be checked before the build menu exists.

## 8. Test plan

All tests run with `node --test` and need no browser.

| Test file | What it proves |
|---|---|
| `data.test.js` | All five data files load, pass validation, and cross-reference correctly. Bad data is rejected with a clear message. |
| `mapgen.test.js` | The map is 64 x 64. The same seed gives the same map. A different seed gives a different map. All guarantees hold. Coast tiles all touch water. The start site is valid. |
| `placement.test.js` | Each placement rule accepts and rejects correctly: water, forest, overlap, map edge, lumberjack forest count, fisherman coast edge, farm on full fertile block. Costs are checked. A failed placement changes nothing. |
| `roads.test.js` | A building is connected only through a road chain to a warehouse. Diagonals do not connect. Removing one road tile disconnects what is behind it. Demolishing a warehouse disconnects its network. |
| `production.test.js` | A lumberjack makes exactly the expected wood over time. A sawmill consumes 2 wood per plank. Missing input, no road and full storage each stop production with the right status and resume correctly. No goods are created or lost. |
| `population.test.js` | Houses fill only when served and fed. One fisherman sustains 20 residents and not 24. Residents leave when unmet and stop at the floor. Older houses are fed first. Worker houses need bread to grow past 4. |
| `upgrade.test.js` | Upgrade succeeds only when the house is full, fed, and bread is available. It charges 5 planks and 20 coins. Each failure reason is reported. |
| `economy.test.js` | Taxes, base income and upkeep match the data to the thousandth of a coin. Coins stop at zero. Building is refused at zero and works again after income. Demolish refunds half and removes upkeep. The last warehouse cannot be demolished. |
| `win.test.js` | The game is not won at 99 Workers and is won at 100. Farmers do not count. The win tick is recorded once. |
| `determinism.test.js` | Two games given the same commands end in exactly the same state. |
| `integration.test.js` | A scripted mini-city runs the full chain from the real starting resources: wood, planks, fish, grain, bread, a Worker house. Also checks that the real generated island has reachable sites for every building. |
| `boundaries.test.js` | No file in `src/sim/` uses browser or Node features, the clock, or the built-in random function, and none imports from outside the folder. |
| `balance.test.js` | The balance targets from the brief, checked against the shipped data: starting stock, one fisherman per 20 residents (on paper and in play), about +40 coins a minute for the winning city, and no dead ends. |
| `bot.test.js` | The Phase 2 gate. The bot wins on the shipped island in 25 to 40 minutes, with no long waits, income near +40 at the win and never below +10 after minute 5. It also wins on five other islands and from three bad openings. |
| `iso.test.js` | Tile to screen and back returns the same tile for every tile, at several zooms and pans. Zoom keeps the point under the cursor fixed. Picking finds roofs, and the nearer of two overlapping boxes. |
| `ui.test.js` | The logic behind the UI: every reason code has a sentence, previews agree with what a click then does, road lines are unbroken, the info panel says the right thing for each kind of building. |
| `loop.test.js` | Real time becomes whole ticks. Speeds 2x and 4x, pause, and a stalled tab all behave. |
| `save.test.js` | A game that is saved, turned into text, read back and played on ends exactly where it would have without saving. Tested on real bot games at several moments, on a won game, on another island and on a hand-made one. Twenty kinds of damaged save, a changed rule and a newer version are each refused. Changes to looks and names are not. |
| `title.test.js` | The save slot, with a stand-in for the browser's storage: reading, writing, failing storage, unreadable text. What the title screen offers in each case, and that a new game never replaces a saved one without a second press. |
| `atmosphere.test.js` | Dust appears only for a building that is new or gone since the last frame, never for a game just opened, and at most twelve at once. Night is 0 through the day, rises and falls smoothly, repeats every 8 game minutes, and stands still while the game is paused. Neither changes the game. |
| `difficulty.test.js` | Normal is exactly the game as it was, with the same rules stamp. Easy and Hard change only coins, base income and tax. Each has its own stamp, so a save cannot load as another difficulty. The sensible build orders win on all three. On Hard a reckless opening strands the town, and demolishing is shown to be the way out. |
| `artisans.test.js` | The wool and cloth chain creates and loses nothing. Artisan houses need cloth and empty without it. The win counts Workers or better. The goal after the win is recorded once. The bot reaches it 15 to 30 minutes after the win, on four islands, with the first act unchanged. A game saved before Artisans existed loads and plays on as it would have. |
| `undo.test.js` | Undoing an action at once leaves the game exactly as it was, for buildings, road, demolishing and upgrading, and for 600 random actions. Undo gives back the whole cost. It is refused after 30 seconds, when there is nothing to undo, and when a demolish's refund has been used. The undo record is saved with the game, and a save from before undo existed still loads. |
| `guide.test.js` | The shipped guide has no mistakes, and 23 kinds of mistake are each refused with a sentence. Each kind of test counts the right thing. Steps are ticked and never unticked. A full winning game finishes the guide. The guide never changes the game and is not one of the rules. |
| `sound.test.js` | Every sound is short, not too loud, and starts and ends in silence so it cannot click. Good news rises and bad news falls. The sea loops with no join. With a stand-in for the browser: nothing plays before the first click, the same sound cannot pile up, muting silences everything, and a browser with no sound causes no error. |
| `life.test.js` | Walkers and carts only ever stand on roads, and boats only on water. A cart carries what its producer made and ends beside a warehouse. A boat goes out and comes home with the fisherman's work. Nothing moves while paused. A game with life ends identical to one without. Removing roads, loading another game and a jump in time cause no error. |
| `compare-games.test.js` | The comparison behind the browser checks finds each kind of difference (a changed value, an entry on one side only, a longer list, a list against an object, 0 against null) and names it by its full path. The undo history is kept apart. It changes neither game. |
| `art.test.js` | Every building and house tier has a drawing. Every drawing runs in every state, uses only valid colors and stays inside its own plot. A building with no drawing falls back to a box. Stored pictures change only when the look changes. Drawing never changes the game. |

Later phases add:
- **Phase 2:** the bot run is the balance test. It reports time to win, the coin curve, and any step that waited more than 5 minutes.
- **Phases 3 and 4:** I open the game in a browser, drive it with mouse and keyboard, and check the screen and the error console. These checks are manual and are recorded in `TESTLOG.md`.

## 9. Honest limits of this design

- **No carriers** means the map layout matters less than in a real Anno game. Roads are a yes or no connection.
- **One shared stockpile** means a second warehouse is only extra storage.
- **Older houses eat first** is simple and predictable but not fair. A smarter sharing rule can come later.
- **Forest never runs out**, so several lumberjacks can share one patch of trees.
- **The balance numbers are untested estimates** until the bot runs in Phase 2.
- **Mac is supported by design but not tested.** I only have a Windows machine here.

## 10. The bot

The bot lives in `tools/bot/`, outside the simulation. It uses only the simulation's public face, the same checks and commands the UI will use, so it cannot cheat.

- **Build order.** A JSON list such as "build 2 lumberjacks, build a market, upgrade 6 houses". The bot does the steps in order and waits when it cannot afford one. It records what it waited for.
- **Layout.** Houses, markets, sawmills and bakeries go on a pattern of 2x2 cells with every third row and column kept clear for roads, so the town never walls itself in. Lumberjacks, fishermen and farms go wherever the terrain allows.
- **Roads.** For each building the bot finds the cheapest route from the existing road network and pays for it.
- **One reflex.** If there is no room left for a house near any market, the bot builds another market first. Apart from that it never deviates from the order and never demolishes.
- **A person's pace, optionally.** Given a pace from `paces.json`, the bot waits a random few seconds after each action, as a person would. The waits are seeded, so a run can be repeated.

A fixed order is deliberate. When a game goes badly, the cause is the order or the balance numbers, not a clever bot hiding a problem.

Limits: the bot cannot place buildings larger than 2x2, and it plays far more cleanly than a person.

## 11. The UI

The UI is split so that as much as possible can be tested without a browser.

- **Pure logic, tested in Node:** `text.js`, `tools.js` and `panelModel.js`. They answer questions such as "what would a click here do?" and "what should the panel say?" using the same checks the simulation's commands use. A preview can therefore never disagree with the click that follows.
- **Page code, checked in the browser:** `gameUi.js` and the panel files. They only show what the pure logic returns and send commands.
- **One way in.** The UI changes the game only by calling `execute`. It never edits the state.

Two queries were added to the simulation's public face for the UI: `buildingIssue` (the one thing most wrong with a building) and `inMarketRange` (would a house here be served).

### The UI playthrough

`tools/ui-playthrough.js` plays a build order (the standard one unless another is named) through the real UI. It clicks menu buttons, clicks and drags on the canvas, selects houses by their roofs and presses Upgrade. Only the passing of time is done directly. It is run from the browser console, or for every order by `tools/browser-checks.mjs` (section 40), and takes about a second.

It ends in exactly the same game state as the headless bot. That is strong evidence that every UI action does what the matching command does. It is not evidence about how the game feels to a person.

### The random-input test

`tools/ui-monkey.js` sends thousands of seeded random clicks, drags, scrolls and key presses to the page. After every action it checks that the game still makes sense: coins not negative, goods whole numbers, no house over capacity, every building on exactly the tiles it claims, the camera within its limits. A failure can be repeated exactly by using the same seed. It runs from the browser console.

Both tools are run on `http://localhost:5173/?fresh`, a test page that opens a new game on the standard island with no title screen and never saves. The random-input test is also run on `?demo`.

## 12. Saving

Saving is split across three places, so that the part that matters would survive a move to a game engine.

- **`src/sim/save.js`, the what.** `saveGame(game)` returns plain data: the whole state, the island seed that was asked for, a format number, and a stamp of the rules. `loadGame(data, save)` turns it back into a game, or says why not: `not_a_save`, `newer_version`, `rules_changed` or `damaged`. It has no browser code and never fails with an error on bad input.
- **`src/platform/saveStore.js`, the where.** One slot in a storage box that is handed to it. In the browser the box is the page's own storage. In the tests it is a stand-in. Every failure of the box is caught, because a browser may block or fill its storage at any time.
- **`src/main.js`, the when.** It saves every 10 seconds, when the page is hidden or closed, and before going to the title screen. It also stores where the player is looking, which is not part of the game state.

**The rules stamp.** A save made under one set of numbers may be nonsense under another, for example a house holding more residents than its new limit. So each save carries a short stamp worked out from every rule in the data files, and loading refuses a save whose stamp differs. The island seed, the notes, and names, colors and shortcut keys are left out of the stamp, because they cannot break a game.

**The damage check.** A save is checked in about twenty ways: whole numbers where they belong, buildings of known types that sit on the tiles the map says they do, residents within a house's limit. Then everything worked out from what is built where (road connections, storage, market coverage) is calculated afresh and must match what the save says.

**Limits.** One slot, one browser. Two tabs open on the game overwrite each other, and the last to save wins. The speed setting, the picked tool and the tip line's memory of shortages are not saved.

## 13. Sound

Sound follows the same split as saving.

- **`src/audio/`, the what.** A sound is a recipe: a few voices, each a tone or a burst of noise with a pitch, a length and a loudness. `synth.js` works a recipe out sample by sample into a plain list of numbers. Nothing here touches the browser, so every sound is made and measured in the tests, and the same code would feed a game engine's sound system.
- **`src/platform/audio.js`, the how.** It hands those numbers to the browser's sound system, which is passed in. It sets nothing up until the first click or key press, never starts the same sound twice within 60 milliseconds, plays at most six at once, and does nothing at all if the browser has no sound.
- **`src/ui/gameUi.js`, the when.** The UI reports seven kinds of moment through one callback, `onSound`. It does not know whether anything is listening. The simulation knows nothing about sound.

Why make sounds from numbers and not use the browser's built-in tone makers: a list of numbers can be checked in a test (how long, how loud, silent at both ends), is the same in every browser, and is not tied to browsers at all.

**Limit.** A test can measure a sound. It cannot hear one. Whether these sounds are pleasant has not been checked by anyone.

## 14. Undo and the guide

**Undo is a command.** The UI may only change the game through commands, so undo is one: `{ action: 'undo' }`. Every command that works leaves a note in the state (`state.undo`) saying how to take it back, and the next command replaces the note. Because the note is part of the state, it is saved with the game, and two games given the same commands still match exactly.

- A building just placed: remove it and return its whole cost. Its number is handed back too.
- Road just laid: lift those tiles and return their cost.
- A building just demolished: put its record back in the same place in the list (older houses are fed first), and take back what the demolish gave. If that has been used, the undo is refused.
- A house just upgraded: put its old record back and return the cost.

**The promise that is tested.** Undoing an action in the same instant leaves the state identical to what it was before the action, to the last number. A test does this for 600 random actions. It found one thing that did not come back: the one-word status of a producer that had been cut off and reconnected read "working" where it had read "storage full". The game corrects that word on its next tick, but the undo now restores it exactly.

**The guide is not a rule.** Its steps are in `data/guide.json`, loaded with the other data files, but only the UI reads it. `src/ui/guide.js` has the tests a step can use and the rule for which step is shown. It has no page code and is tested in Node.

**Saved games and the data files.** A saved game is refused when the rules it was played under have changed. Two things added in this phase live in the data files and are not rules in that sense: how long undo lasts, and the guide. Both are left out of the rules stamp, so adding them did not make existing saved games unusable. The stamp was checked before and after and is unchanged.

## 15. Adding content, and games saved before it

Phase 12 added two goods, two buildings and a tier by editing data files, with three small changes to the rules code. This section is for whoever adds the next thing.

**What was already general.** Goods, buildings, tiers, needs, upgrade paths, the tip line and the info panel all read the data. A new good or producer needs no code.

**What had to be written.**
- **Goals count a tier "or better".** Each tier knows itself and every tier above it (`andAbove`, worked out from the upgrade paths). The win is 100 Workers or better. Without this, upgrading Workers to Artisans would have pushed the win further away.
- **Milestones.** `config.json` may list goals for after the win. The state records the tick each was reached, the same way it records the win.
- **Drawings.** Each new building and tier needs a drawing in `src/render/art/buildings.js`, or it shows as a plain box.

**Older saved games.** A saved game is normally refused once the rules change, because old numbers under new rules can describe an impossible game. Adding things is the exception: a game saved before wool existed is still a possible game, with no wool in it.

- `config.json` has an entry, `addedLater`, naming everything added since saved games began. Since Phase 15 it is a list of rounds, oldest first (section 18).
- The rules work out an older stamp for each round, `olderStamps`: what the stamp would be without that round and every round after it.
- A save whose stamp matches one of them is carried forward: the new goods are added at zero, and, if the goals after the win are new to it, none counts as reached. Then it is checked like any other save.
- If one of the old numbers has changed as well, the older stamp no longer matches, and the save is refused as before. Changing one of the new numbers does not affect it.

To add a good, building or tier of your own and keep older saves working, add a round naming it at the end of `addedLater`. The stamp before Phase 12 was `6fe08f1bee9bb754`. A save made in the browser under the old data carried exactly that stamp and was continued under the new data.

**The bot.** A build order may carry `"pastWin": true` to play on after the win until its steps are done and every milestone is reached. An upgrade step may say which upgrade: `{ "upgrade": 3, "to": "artisan" }`.

## 16. Difficulty, and the sharp close-up

**Difficulty is applied to the data before the rules are made.** `withDifficulty(data, id)` in `src/sim/rules.js` returns a copy of the data files with one difficulty's numbers written in. The rules are then compiled from that copy, exactly as from any data. So the simulation has no "if hard" anywhere: it only ever sees numbers.

- A saved game records its difficulty, as it records its island seed, and loading rebuilds the same rules.
- Each difficulty gives a different rules stamp, because the numbers differ. A saved Easy game is refused if someone edits what Easy means, and a save cannot be loaded as another difficulty.
- The list of difficulties itself is left out of the stamp, and Normal changes no number. So adding difficulties did not disturb any existing saved game. The stamp was checked before and after and is unchanged.

**The sharp close-up.** The ground is normally one large picture, stretched or shrunk to the zoom. Zoomed far in, stretching makes it soft. Drawing the ground shape by shape every frame was measured in Phase 7 as far too slow. The answer is in between:

- When the picture would be stretched by more than about 1.4 times, and the view has not moved for a fifth of a second, the renderer draws only the tiles on screen into a hidden canvas the size of the screen, and shows that.
- It is drawn once and reused for as long as the view is still. The moment the view moves, the stretched picture is used again.
- `createTerrainPainter` and `createForestPainter` take a range of tiles for this, so only what is in view is worked out.

In my test browser the one frame that makes the sharp copy took about 50 ms longer than a normal frame. After that, frames with the sharp copy were a little faster than frames with the stretched picture, because the copy goes on pixel for pixel.

**House looks.** A house's look is its building number divided by three, remainder taken. The drawings take it as one more input, like "is anyone living here", and the stored pictures are keyed by it.

## 17. Looks that are worked out, not stored

Phase 14 added three effects. Like the walkers and the house looks before them, they follow one rule: **a look is worked out from what the game already holds, and nothing is added to the game for it.**

- **Dust** needs to know a building is new. The renderer does not ask the game. It remembers which building numbers it saw last frame and compares (`src/render/effects.js`). A game that has just been opened shows none, because everything in it was already there.
- **Day and night** is a function of the game clock (`src/render/daylight.js`): give it the game time in seconds and it returns how much night there is. Nothing is stored, so a loaded game is at the right time of day by itself.
- **Chimney smoke** is drawn fresh each frame on top of a house's stored picture, the same way as the bakery's smoke, when the house has residents.

Because none of this is in the game state, saved games are unaffected, and the check that a full game through the UI ends identical to the headless bot still holds.

**Night is drawn in the middle of a frame on purpose.** The order is: water, ground, roads, buildings and figures, dust, then the night tint and house lights, and only then the numbers over houses, the outlines, the placement preview and the warning marks. So everything the player reads is drawn after the tint and is never dimmed.

## 18. Staff, and several rounds of additions

**The staff rule is one small file,** `src/sim/staff.js`, with two functions.

- `staffing(game)` only reads. It adds up the `staff` of every producer linked to a warehouse, counts the residents, and returns how many are needed, how many the town has, and the speed production runs at in thousandths (`ratioMilli`, 1000 is full speed). The top bar, the panels, the tip line and the bot all use it.
- `staffWorksThisTick(game)` is called once a tick, at the top of the production step. It adds `ratioMilli` to a counter in the state, `staffClock`. If the counter has not reached 1000, the producers do not work this tick. Otherwise 1000 is taken off and they do. At 75% staffing, three ticks in every four are worked.

Why it is done by skipping whole ticks:
- **Production itself did not change.** A cycle is still a whole number of ticks. With enough staff the counter never moves, and the game plays tick for tick as it did before the rule. The tests check that against a game with the rule taken out.
- **It is all whole numbers,** so the same game always plays the same, on any machine.
- **Every producer is slowed alike,** so there is no question of who gets the staff first.

`staffClock` is the only thing the rule adds to the game state. It is a whole number from 0 to 999, it is saved with the game, and loading refuses anything else. Commands never touch it, so undo is unaffected.

**Switching it off.** Remove `workforce` from `config.json` and the rule is gone: `staffing` reports full speed, and the top bar, menu and panels stop mentioning staff. The `staff` numbers on the buildings are then ignored.

**Several rounds of additions.** Until now one older rules stamp was recognised: the game before wool, cloth and Artisans. With staff there are two generations of saved games out in the world, so `addedLater` became a list:

```
"addedLater": [
  { "goods": [...], "buildings": [...], "tiers": [...], "upgradesFrom": [...], "config": ["milestones"] },
  { "buildingSettings": ["staff"], "config": ["workforce"] }
]
```

- `buildingSettings` is new: it names a setting that was added to buildings.
- For each round, the rules work out the stamp the data would have without that round and all later ones. On Normal these are `6fe08f1bee9bb754` (before Phase 12) and `b16fd0a9142282c9` (Phases 12 to 14). Both are checked by name in `tests/staff.test.js`. If that test fails, a rule those games were played under has changed and every game saved back then will be refused.
- A save is carried forward by what it lacks. A save from Phases 12 to 14 already has its goals after the win, so they are kept. Before this phase they were always wiped, which would have cost such a save its "100 Artisans" record.
- A single round written as one object, the old form, is still read.

**The bot** now reports the minutes it spent short of staff and the slowest speed it fell to. Its build orders were not changed.

## 19. Closing a building

Two commands, `{ action: 'close', id }` and `{ action: 'reopen', id }`, both in `src/sim/commands.js`.

- **What is stored.** A closed producer carries `closed: true` in its production record. An open one has no such entry at all. So a game in which nothing was ever closed is, byte for byte, a game from before closing existed, and no older save needed carrying forward. A test checks that a bot game holds no trace of the word.
- **No data file changed,** so the rules stamp is the same as in Phase 15 (`10d0dc80671f7e66` on Normal).
- **The status word.** A producer's one-word status gains `closed`. It is worked out, like the others: no road beats closed, closed beats everything else. `syncProductionStatus` sets it whenever roads change, so a closed building that is cut off and joined again is still closed.
- **The production step** skips a closed producer before it can take inputs or advance. Its progress is left where it was.
- **Staff.** `staffing` leaves closed producers out of the count.
- **Undo.** Each command leaves a note with the building's number and the status word it had, so undoing puts back that exact word. The random undo test now throws closes and reopens in with placing, roads and demolishing, and requires each kind to have been undone at least five times.
- **Loading** refuses a closed mark that is anything but `true`, a status word that disagrees with the mark, and an undo note that does not match the building.
- **The UI** adds the two buttons through `panelModel.js` like any other panel action. Their ids are `closeBuilding` and `reopenBuilding`, because `close` already means the panel's own × button.
- **The renderer** draws a grey mark on a closed producer, after the checks for a problem or a ready upgrade, so a real problem is never hidden by it.

## 20. Scenarios

**A scenario is applied to the data before the rules are made,** the same way a difficulty is. `withScenario(data, id)` in `src/sim/rules.js` returns a copy of the data files with one scenario's settings written in: its island seed, start, goal, goals after the win, and staff numbers. The rules are then compiled from that copy. So the simulation has no "if this scenario" anywhere, and a scenario can only change what the data files can already express.

- **Order.** Scenario first, then an island asked for by number, then the difficulty. `createGame(data, { scenario, seed, difficulty })`.
- **The standard game does not notice.** The `scenarios` list is left out of the rules stamp, like the list of difficulties. A test compares the standard game with and without the list in the data: same stamp, same game.
- **Each scenario has a stamp of its own,** because its numbers differ. Names, descriptions and medal times are inside the list, so they are not stamped and can be changed freely.
- **Saving.** A save records its scenario, as it records its difficulty and island. Loading applies it again before checking the stamp. A save with no scenario entry is a standard game, so every older save loads as before. A scenario that has been removed from the data, or whose rules have changed, is refused as `rules_changed`.
- **Medals** are worked out, not stored: `medalFor(rules, wonAtTick)` in `src/sim/summary.js`, and `summary.win.medal`. The game state gained nothing in this phase.
- **Best times** are not part of any game. `src/platform/records.js` keeps one best time per scenario in a storage box it is handed, the same pattern as the save slot. Only a game begun from the title screen reports a time.
- **The title screen** gets its list from `titleModel`, which is plain data and tested in Node: each scenario's name, goal, medal times and best time.
- **The checking of data** looks at every scenario each time the game starts, not just the one being played, so a mistake in any of them is reported at once. Only the settings listed in `SPEC.md` section 18 are allowed.

**For testing.** `?fresh&scenario=fishing-village` opens a scenario on the test page, which never saves. A bot build order may name the scenario it was written for (`"scenario": "fishing-village"`), and `node tools/bot.mjs village` then plays it there. `--scenario` plays any order in any scenario. The through-the-buttons test tool now makes the upgrade a build order names (`"to": "artisan"`); before this phase it took whichever house was ready, which no build order had yet depended on.

## 21. Trade

All of it is in `src/sim/trade.js`.

- **What is stored.** `state.trade` holds the ship's timer, the standing orders, and a record of the last call (what was sold and bought, and for how much). The orders are kept in the order the goods are listed, whatever order they were given in, so the same orders always give the same saved text. Undo depends on that.
- **The tick.** `stepTrade` runs after the houses have eaten and before income is settled. With no harbour linked to a warehouse it holds the timer at 0 and returns, so a game with no harbour plays exactly as before. A test proves the standard bot game is identical with or without trade in the data.
- **The data.** `config.trade` sets the interval and the ship's room per harbour; remove it and trade is off. Each good may carry `trade: { sell, buy }`; the data check refuses a buy price that is not higher than the sell price. The harbour is a new category of building, `harbor`.
- **Older saves.** A third round in `config.addedLater` names the harbour, the new `goodSettings` kind (a setting added to every good, here `trade`), and `config.trade`. Loading a save with no trade record gives it an empty one. The stamp of games saved in Phases 15 to 17, `10d0dc80671f7e66`, is named in `tests/staff.test.js` beside the two older ones. Scenario games from Phase 17 are carried forward too, because older stamps are worked out on the data after the scenario has been applied.
- **Loading** refuses a timer at or past the call, an order for a good with no prices, an order of an unknown kind, a level outside 0 to 999, a last-call record with negative or unknown goods, and an undo note that does not fit.
- **The ship on the map** is worked out in `src/render/life.js` from the timer and the last call, so it needs nothing stored and is always in step with the game. It is drawn in `src/render/art/actors.js`.
- **The panel.** `panelModel` lists one row per tradable good. Each button carries the whole command it gives as text, `trade:good:mode:level`, so the screen code only passes it on.
- **The bot** understands a build-order step `{ "trade": "wood", "mode": "sell", "level": 60 }`, and so does `tools/ui-playthrough.js`, which gives it by clicking the harbour's panel. `tools/bot/orders/merchant.json` uses it.

## 22. Carts

All of it is in `src/sim/carts.js`.

- **What is stored.** `state.carts` lists every warehouse's carts: home warehouse, what it is doing (`home`, `out` or `back`), the producer it is going to, the length of its trip and how much is left, and its load. Each producer's record gains `yard` (goods waiting) and `haul` (its nearest warehouse by road and how many road tiles away).
- **`haul` is worked out, like `connected`.** `recomputeHauls` runs in `refresh` after the road connections: one search outward along the roads from every warehouse at once, with warehouses earlier in the list winning ties. Loading checks it against a fresh calculation, as it does connections.
- **A trip's length is fixed when the cart sets out**: road tiles times `ticksPerTile`. Changing the roads does not change a trip already under way.
- **Buildings come and go with their carts.** `addBuilding` gives a warehouse its carts; `removeBuilding` takes them away, and turns back any cart on its way to a producer that is gone. A demolish keeps a copy of all the carts in its undo note, so undoing it puts them back exactly. The random undo test in `tests/carts.test.js` checks this.
- **The rule can be switched off.** Without `config.carts`, production puts goods straight into the stockpile as before, `state.carts` stays empty, and nothing on screen mentions carts.
- **Tests.** `testGame` and `richGame` in `tests/helpers.js` now switch carts off unless asked (`{ carts: true }`), so a test of another rule sees goods arrive at once, as it was written to. Games made with `createGame(loadData())`, which includes every bot test and every whole-game test, have carts, as players do. `withoutCarts(data)` gives the data of Phase 18 exactly.
- **On the map.** `src/render/life.js` draws each cart that is on the road at its true place: it finds the road route between the cart's warehouse and its producer, and places the cart the share of the way the game says it has come. Routes are kept until a road or building changes. With the rule off, the old carts for show are drawn instead.
- **The bot** reports `cartWaitMinutes`: producer-minutes spent waiting for a cart, not counting waits for room in the stockpile, which more carts would not cure.

## 23. Materials, and the bot's warehouses

**Materials** are an extension of `src/sim/carts.js`, switched on by `config.materials` (which needs `config.carts`).
- Each producer's record gains `store`: the materials it holds. Production takes a cycle's inputs from `store` instead of the stockpile when `rules.materials` is on.
- **Dispatch.** A producer is a candidate if it has goods to collect (as in Phase 19) or if `runOut` says it cannot start its next cycle and a cart could bring enough. Candidates that have run out go first. When a cart sets out for a workshop, `materialsFor` takes materials from the stockpile onto the cart: as much as fits in the store and on the cart.
- **Arrival.** The cart drops its materials into the store, then loads finished goods, now also only as much as the stockpile has room for, counting other carts on their way home. This replaced Phase 19's "pick up everything, lose what will not fit at home" and means goods are almost never lost.
- **Demolish.** A cart on its way out with materials turns back and returns them.
- **Saves.** A fifth round in `addedLater`: `{ "config": ["materials"] }`. Phase 19's stamp `c7dd0d43d8d2ffb8` is named in `tests/staff.test.js`. Loading checks that a store holds only that workshop's own materials, no more than 6 of each, and that a cart on its way out carries only materials its workshop uses.

**The bot** (`tools/bot/planner.js`, `tools/bot/bot.js`) gained two habits, both mirrored in `tools/ui-playthrough.js` so that a game played through the real buttons still ends identical to the bot's:
- `farFromWarehouses`: before building a producer more than 24 tiles, in a straight line, from every warehouse, it builds a warehouse near it first.
- `cartsStruggling`: each time it tries a step, and so every second while it waits, if 3 or more producers are waiting on carts (a full yard, or a workshop out of materials the stockpile has), and it can pay for a warehouse now, and it has not built one for this reason in the last 3 minutes, it builds one beside the worst served of them.

Without these the bot's second act stalled on some islands: it kept building beyond reach and never added a warehouse, which a player warned by the red marks and the tip line would not do.

## 24. The art pass

Phase 21 changed only `src/render/`, two files in `src/ui/` and `ui.css`. No rule, no data and nothing in `src/sim/` changed, so the rules stamp is the same and saves are untouched.

- **Ground shade.** `groundShade(x, y)` in `src/render/art/terrain.js` gives each tile a color factor from 0.94 to 1.06, in 13 steps, from `smoothNoise`: a value on a lattice every 9 tiles, blended smoothly, plus a quarter of one every 4 tiles. Still made only from `hash2`, so an island always looks the same.
- **The grid** is no longer in the ground picture. `paintGrid` draws it each frame, only when the overlay has `grid: true`, which `gameUi.js` sets while the road or a building tool is picked. `gridLines` turns the land tiles in view into one line per stretch of land along each row and column of tile edges (117 lines for the whole island), which costs about 1 ms. The first version outlined every tile and cost about 14 ms a frame.
- **The shore** in `createTerrainPainter`: foam on all four sides where land meets water, a wash line moved out over the water by `outward`, wet-sand strips on beach tiles, a cliff foot and a light lip.
- **Shadows** in `renderer.js`: two shapes per building, a wide soft one and a darker core, stretched along the building's x side by its height.
- **Roofs** in `kit.gable`: each slope filled with a gradient (`fade`), rows and staggered joints drawn in one path each (`strokes`), a dark eave line and a light ridge. `kit.box` fades walls 6 pixels or taller toward the ground. Building pictures are drawn once and kept, so this costs nothing per frame.
- **Figures** in `src/render/art/actors.js`: still small rectangles, with round shadows (`groundShadow`), arms, a shaded side and round wheels.
- **Tool groups** in `src/ui/buildMenu.js`: `add()` takes a group, and the first tool of a new group gets the class `group-start`.

## 25. The second island and your ship

- **The map.** `withSecondIsland` in `src/sim/mapgen.js` generates the second island on its own seed (the home island's plus 7919) and copies both into a wider map. `map.second` is the box of tiles it lies in, and is saved with the map. A hand-made map in a test may have one too.
- **Islands.** `src/sim/islands.js`: `islandAt` (inside the box is the second island, everything else home), `stockOf` (`state` itself for home, `state.second` for the second island: both have `goods` and `storageCap`), and `paysFrom` (home, until the second island has a warehouse and a harbour).
- **Every use of the stockpile** now takes the island: `affordReason`, `pay` and `refund` take one; production, houses, carts (each cart's island is its warehouse's) and the upkeep of storage room use the building's own. Undo records say which island paid (`from`); older records have none and mean home.
- **The lock** is in `siteReason`: `island_locked` before the win.
- **Your ship.** `src/sim/ship.js`: `state.ship` holds the orders, phase, island, time left, trip length and cargo. `recomputeShipRoute`, called by refresh, finds each island's oldest connected harbour and the sea distance between them by a search over water (`seaTiles`). A harbour's berth is the water beside it or across one beach tile, because a harbour need only touch the beach. `stepShip` runs after the trade ship each tick.
- **Command:** `{ action: 'ship', good, way }`, way 'out', 'back' or 'off'. Undoable.
- **Saves.** A sixth round in `addedLater`: `{ "mapSettings": ["second"], "config": ["fleet"] }`. 'mapSettings' is new: it names entries added to `map.json`. Loading an older save widens its map (`widenForSecondIsland`), adds an empty second stock and a ship at rest.
- **Drawing.** `src/render/life.js` imports nothing, so the renderer hands it `islandAt`, `seaPath` and `shipHarbour` when it is made. Your ship follows `seaPath` by the share of its crossing done.
- **The bot** builds on one island at a time: `createPlanner(game, { island })`, home if not given. Before this, after the win its planner could pick a site on the second island.

## 26. Grapes and wine

- **Data.** Two goods (`grapes`, `wine`), two buildings (`vineyard`, `winery`), a need for wine on the Artisan tier, and `capacityWithout: { "wine": 8 }` on that tier. `wine` is marked `neededOnceSecondIslandOpens` in `goods.json`.
- **Placement.** A new rule, `placement.island: "second"`, checked in `siteReason` (`needs_second_island`).
- **Houses.** `needCounts(game, good)` says whether a need counts yet. `houseCapacity(game, house)` is the tier's capacity, or the `capacityWithout` number while a counted need there is unmet. `stepHouses` grows a house only to that, and lets residents above it leave one at a time. Such a need never makes a house "unsatisfied", and `upgradeReason` does not wait for it.
- **Settlers.** `rules.settlers`: `grantMilli` added once in `checkWin`, and `incomeMilliPerMinute` added to the base income in `incomeRates` once `paysFrom(game, SECOND)` is the second island.
- **Saves.** A seventh round in `addedLater`, with two new kinds of entry: `tierNeeds` ("artisan:wine") and `tierSettings` ("capacityWithout"), plus `config: ["settlers"]`. Phase 22's stamp `57f32b31a0a7ccda` is named in `tests/staff.test.js`. Loading gives every house the needs its tier has gained since.
- **The bot.** New steps: `{ "found": "second" }` (a harbour at home facing the island, then the island's warehouse and harbour), `{ "build": ..., "island": "second" }`, and `{ "ship": good, "way": ... }`. In a game with no second island, those steps and the trade orders are skipped. A new habit: short of staff (under 90%) with 300 coins to spare, it builds a house, at most every two minutes, after the win only.

## 27. Levels your ship keeps back

- `state.ship.keep`: good to level, only for levels above 0. Kept apart from `state.ship.orders` so that orders saved before Phase 24 need no change; loading adds an empty `keep`.
- `load` in `src/sim/ship.js` skips a good once its stock is at its level. Command `{ action: 'shipKeep', good, keep }`, 0 to 999, undoable.
- **The test page `?fresh&paused`** opens with the clock stopped, and `tools/ui-playthrough.js` stops the clock when it starts and reports `startedAtTick`. Before this, a run started a second or two after the page opened ended differently.

## 28. Cart reach on the map

- `roadReach(game)` in `src/sim/carts.js` is the road search the carts already used, now shared: for every road tile, the distance to the nearest warehouse and which one. `recomputeHauls` uses it.
- `cartReachMap` and `haulIfPlaced` in `src/ui/tools.js` turn it into tints and a distance for the building being placed; `haulText` in `src/ui/text.js` says it. `gameUi.js` draws them each frame while placing; working it out takes about 0.2 ms on the demo town.
- **Measuring the top bar:** call `window.harborfall.ui.frame(0)` first. A hidden pane may not have drawn a frame yet, and then the bar is empty and seems to fit.

## 29. A scenario that opens the second island

- `withScenario` copies a scenario's `secondIslandOpen` into `config.secondIslandOpen`; the rules carry it as `secondIslandOpenAtStart`.
- `secondIsOpen(game)` in `src/sim/islands.js` is now the one test for "may the second island be used": the win, or that setting. `siteReason`, `needCounts`, the advisor and the bot's founding step all ask it.
- The bot's `tools/bot/orders/vintners.json` settles the island first and sets levels to keep back.

## 30. Prices that move

- `state.trade.pressure`: per good, units sold to the ship less units bought, kept only when not 0 and in the order the goods are listed.
- `priceFactorMilli` and `currentPrice` in `src/sim/trade.js` give the price at the next call: the pull is cut by `keepPerCall` first, as the call will cut it. `stepTrade` takes those prices, then cuts the pull, then trades, then adds what it sold and bought.
- `rules.tradePrices` is null when the entry is gone, and prices are then fixed as before.
- A ninth round in `addedLater`: `{ "config": ["tradePrices"] }`. The stamp of Phases 23 to 26 is `4ee7c364766b8ba6`.

## 31. Best times and island numbers

- Best times live where the scenario ones do (`src/platform/records.js`, the storage key `harborfall.scenarios`). The standard island's are kept as `standard:easy`, `standard:normal` and `standard:hard`, which cannot clash with a scenario id.
- `recordIdFor(game, standardSeed)` in `src/ui/titleModel.js` picks the record a game counts toward: the scenario's id, the standard island's on the game's difficulty, or null. `main.js` calls it once and reports the win from its frame loop, as before.
- `titleModel` gains `standardBest` (difficulty id to text or null) and `island` ({ min, max, confirm }). `islandNumberFrom(text)` turns what was typed into a number or null; it accepts only digits, so "1e3", "3.5" and "-5" are refused.
- The title screen resolves `{ choice: 'island', seed, difficulty }` for an island by number, and `chooseGame` makes `createGame(data, { seed, difficulty })`, as the random island does.
- The box is a text box with the number keyboard, not a number box, because a number box lets "1e3" through and hides what it refused.
- No save format or rules change, so the rules stamp is unchanged.

## 32. Rounded ground, smooth roads, four house looks

Phase 29 changed only `src/render/art/terrain.js`, `src/render/art/buildings.js` and one line of `src/render/renderer.js`. Nothing in `src/sim/` or the data changed, so the rules stamp is the same.

- **Rounded corners.** `roundedTile` draws a tile with any of its corners replaced by a quadratic curve that starts `ROUND` (half a tile) along each side; `fillet` draws the matching small curved piece into the corner of a tile from the ground around it. A corner is rounded when both neighbours that share it are outside the ground being drawn; a corner is filled when both are inside and so is the tile across it. Two tiles that touch only at a corner are each rounded and not joined.
- **Ground in layers.** The kinds of ground are drawn in the order `data/map.json` lists them, each over all the kinds before it (beach, then grass, fertile land and forest). A layer's rounded corner shows the layer beneath. A tile whose four neighbours are all in its own layer or above is drawn in its own layer only, which keeps the work near one shape per tile.
- **The shore.** `shorePieces(map, area)` gives the shore as short straight pieces in tile units, each with the direction it faces out to sea: the sides of land tiles cut short where a corner is rounded, and each curve in six pieces. The cliff (shaded by how each piece faces), foam, wash, wet sand and the shallows are all drawn from it. Foam moves smoothly from the cliff foot to the water's edge as a curve turns away from the viewer.
- **The shallows** are five wide strokes along the shore, drawn on the picture stretched to twice its height (`ctx.scale(1, 0.5)`), so each band is the same width in tiles whichever way the shore runs. They are drawn straight onto the canvas, not kept as shapes. The earlier version drew thousands of small ovals and took 0.37 of a second to build the ground.
- **Roads** in `createRoadPainter`: one path along the middle of the roads, stroked twice (a darker verge 21 pixels wide, then the surface 17 pixels wide), with round joins. A road tile with two road neighbours at a corner gets a curve, unless the tile in that corner is road too. Drives to buildings are straight-edged shapes, only where the road ends. Where four road tiles meet round a corner, a small square fills the middle.
- **House looks.** `HOUSE_LOOKS` (4) and `houseLook(id)` are in `src/render/art/buildings.js`. The look comes from `hash2` of the building number. Roof and wall colors per look are tints mixed into the data's color.
- **Measured** in the browser (forcing each frame to finish): the same frame times as before, about 15 to 22 milliseconds in the hidden test pane, old and new in turns. The whole-island ground picture takes about 93 ms to work out instead of 31; a close-up part 7 ms instead of 1.

## 33. Forests and meadows

Phase 30 changed only `src/render/art/terrain.js` and one line of `src/render/renderer.js`.

- `treesOnTile(x, y, edge)` gives the trees of a forest tile, far ones first: two or three (one or two at the edge), placed round the tile's middle, with a size, a shade (one of three) and whether it is leafy. `forestEdge` says whether a forest tile has another kind of ground beside it. The forest picture and the trees drawn again beside buildings (`paintTrees(ctx, tiles, map)`) both use them, so a tree never jumps when a building is placed near it; a test checks the two draw the same.
- Tree shades are in `PINES` and `LEAVES`. A set of tree paths remembers which shades it used and fills only those.
- `grassWarmth(x, y)`, from -4 to 4, comes from smooth noise on a lattice every 20 tiles. Neighbouring tiles differ by at most one step (a test checks every pair on the island). The grass color is mixed toward `GRASS_WARM` or `GRASS_COOL` by 0.065 a step, then lit or shaded as before, so ground fills are keyed by layer, shade and warmth.
- Undergrowth on forest tiles is part of the ground painter's details.
- **Measured** in the hidden test pane: frame times old and new overlap (about 19 to 30 ms in both). Drawing all 61 forest tiles near the demo town's buildings at once costs about 4 ms more than before; that is the browser painting more trees, not working them out (1.0 ms against 0.6). Painting the whole island's ground once when a game opens takes about 0.87 s against 0.6 s in that pane, mostly the extra meadow colors; a close-up costs about the same as before.

## 34. The buildings, closer

Phase 31 changed only `src/render/art/kit.js` and `src/render/art/buildings.js`.

- **The kit.** `box` takes `base` (and `baseHeight`) for a stone footing. `gable` draws a soft eave shadow on the walls below (`eaves`, on by default) and a trim along the visible gable end. New: `dormer(roof, u0, u1, { at, height, rise, color, wall, window })`, a small upright gable set into the near slope of a roof drawn along u, or rising from the wall when `at` is the wall itself; it works out where its top meets the slope, so it never rises above the ridge. `cylinder` for barrels and the like, `dome` for the oven.
- **Shared parts** in `buildings.js`: `door` (framed, with a plank line and latch), `windowLit` and `windowShade` (frame, glass, glazing bars by `glazing`, sill), `archedDoor`, `leanTo`, and `barrel` (now an upright cylinder).
- The bakery's oven mouth depends on `working`, which the bakery already declared in `ART_USES`. The farm's ears depend on `progress`, already declared. Nothing new changes a stored picture's key.
- **Measured:** drawing every building in all four looks takes about 1.5 times as long as before (about 25 to 59 ms for the whole set in the hidden test pane, against 15 to 43). Pictures are drawn once per zoom step, so this is paid once. Frame times are the same within the noise, measured old and new in turns.
- A test aid in the scratchpad drew every building large in one picture (a "gallery"); it is not part of the project.

## 35. People, and the rest of the buildings

Phase 32 changed `src/render/art/actors.js`, `src/render/art/buildings.js` and `src/render/art/kit.js`.

- **People** in `actors.js`: `drawPerson` draws one person from small shapes (`torso`, `head`, arms as round-ended strokes). Hat shapes are in `CLOTHES` (`hatShape`); `HAIR` and `SCARF` colors follow the person's look. Every look repeats after 20.
- **Stored pictures of people.** A person is a dozen shapes and there may be dozens on screen, which measured at twice the old cost. So `person` keeps each look (kind of clothes, look, stride step) as a small picture, drawn at the sharpness of the canvas's current zoom (`sharpnessFor` from `sprites.js`), and throws them away when the zoom crosses a step. That brought the cost back to the old blocky people's or below (about 6 ms against 8 for 200 people). Where there is no `document` (the Node tests), people are drawn shape by shape, so the tests still see every shape.
- `paintActors` saves and restores the canvas state, because people now set line widths and ends.
- **The kit** gains `stripedPyramid` for the market's awnings.
- **Measured:** frame times old and new overlap at normal zoom; close up, perhaps one to three milliseconds more, within the noise of the hidden test pane.

## 36. Lights

Phase 33 changed `src/render/art/buildings.js`, `src/render/art/sprites.js` and `src/render/renderer.js`.

- **`lights` in the drawings' info**: houses light their windows only when lived in and `lights` is true; the weaver and winery only when working and `lights` is true. It is in `ART_USES` for those, so day and night are kept as different pictures. Left out, it counts as true.
- **The renderer** sets `lights` from how dark it is (`LIGHTS_ON`, 0.3 of the way to night), or always true with day and night off. `artInfo` builds a drawing's info in one place for both pictures. `nightNow` is worked out at the start of each frame, since the buildings now need it.
- **Light colors and who shines**: `LIGHT_COLORS`, `isLight` and `showsLight(id, info)` in `buildings.js`. A light must be painted in one of those colors exactly; a light drawn with `box` would be shaded into other colors, so lanterns are drawn with `dot` (`lantern`).
- **The lights picture**: `lightsOnly(ctx, isLight)` in `sprites.js` wraps a canvas so that any fill or stroke color that is not a light becomes black, keeping its see-through amount. A building drawn through it gives a picture of only its lights, with anything in front of them still in front. `sprites.get` takes it as an optional last argument (`through`), and the picture is stored like any other, under its key plus "lights".
- **At night** the renderer adds each lit building's lights picture over the tinted town with the "lighter" blend at `LIGHTS_STRENGTH` (0.85) times how dark it is, then the warm ground glow in front of each lit building.
- **Measured** in the hidden test pane, Phase 32's code and this phase's in turns: frame times by day and at night the same within the noise.

## 37. Errands and street lamps

Phase 34 added `src/render/lamps.js` and changed `src/render/life.js`, `src/render/art/actors.js` and `src/render/renderer.js`.

- **Errands** in `life.js`: `routeBetween(state, starts, goalIds)` is the road search carts already used, made general. When a walker is added, `errandFrom` gives it, half the time (`ERRAND_SHARE`), a route to a workshop or market, trying up to `ERRAND_TRIES` places; a route shorter than `ERRAND_MIN_TILES` is not used. A walker with a `route` follows it tile by tile and is gone at its end; others step as before. Walkers report `errand` in what they give to draw. `life.js` still imports nothing and uses its own random source.
- **Lamps**: `lampSpots(state)` in `lamps.js` (no canvas, tested in Node) gives where lamps stand. The renderer keeps them until a road or building changes, as the road painter does, and puts each lamp in view among the people, so lamps and buildings overlap in the right order. `lamp` in `actors.js` draws one; `paintLampLights` adds the halo, glass and road light at night.
- **A hidden lamp's light**: lamp light is added after the night tint, so it would show through a building in front. The renderer skips a lamp whose lantern lies inside `roofOutline` of a nearer building: its walls and its roof up to a ridge across the middle. A whole box was tried first and hid lamps that were plainly visible beside a roof's sloping end.
- **Measured** in the hidden test pane, Phase 33's code and this phase's in turns: frame times overlap, though this phase may be one to three milliseconds slower, mostly at night.

## 38. Roads that follow the pointer

Phase 35 changed `src/ui/tools.js`, `src/ui/gameUi.js`, `src/ui/buildMenu.js` and `index.html`. Nothing in `src/sim/` changed: the `road` command already took any list of tiles.

- `extendRoadPath(path, tile)` in `tools.js` (pure, tested in Node) adds the tile under the pointer to the road being dragged: joined with `roadLine` if the pointer skipped tiles, and cut back to an earlier tile if the pointer returned to it. It returns a new list and never changes the one it was given.
- `gameUi.js` keeps the path in `roadDrag.path` and extends it on every pointer move. `draggedRoad()` gives the tiles to preview and to build: the path, or with Shift held (`straightRoad`) `roadLine` from start to end.
- The UI playthrough drags only straight runs, which come out the same either way, so it is unchanged.

## 39. Undo several steps, and redo

Phase 36 changed `src/sim/undo.js`, `src/sim/commands.js`, `src/sim/state.js`, `src/sim/save.js`, `src/sim/rules.js`, `data/config.json`, and the build menu, text and help in `src/ui/` and `index.html`.

- **State**: `state.undo` is still the newest record. `state.undoOlder` holds the ones before it, oldest first, at most `undoSteps - 1`. `state.redo` holds commands undone, the last undone at the end, each `{ command, kind, type, count }`.
- **`remember`** pushes the record it replaces onto `undoOlder` while it can still be undone; if it is too late, so are all older ones, and the list is emptied.
- **`execute`** in `commands.js` is now a thin wrapper round `run` (the old switch). After any command that leaves a new undo record, it stores the command in the record and empties `state.redo`. `undo` and `redo` are handled before `run`.
- **`undoLast`** undoes the newest record as before, then makes the last older record the newest, and pushes the record's command onto `state.redo`. Records saved before Phase 36 have no command, so they can be undone but not redone.
- **`redoLast(game, run)`** carries out the last redo command through `run`, so it does not empty the rest of the redo list, stores the command in the new undo record, and pops the redo only if something was done.
- **Checking saves**: `undoProblem` checks both lists. The newest record is checked against the game as it stands; older ones for their shape only (a newer record may still stand on top of them, so for example a closing undone later need not match the building now). Redo entries must hold a command that can be redone and a kind that command can leave.
- **Tests**: `snapshot` in `tests/helpers.js` now leaves out `undoOlder` and `redo`, the history, so tests that an undo puts the island back exactly still hold; `fullSnapshot` keeps everything, and the new tests use it for saving, loading and two games matching.
- **`undoSteps`** is in `LOOKS_ONLY` in `rules.js`, like `undoSeconds`: not part of the rules stamp.

## 40. Browser checks that run themselves

Phase 37 added `tools/browser-checks.mjs`, `tools/compare-games.js` and `tests/compare-games.test.js`, and changed `tools/ui-playthrough.js`. Nothing in `src/` or `data/` changed.

- **What it runs.** For each build order in `tools/bot/orders/`, standard first: a new page on `?fresh&paused` (with `&scenario=` for an order that names one), and `playThroughUi` in it. Then, in Node, the bot plays the same order on the same data, told to stop at the win (`pastWin: false`), and its game is stepped to the page's last tick. `compareGames` compares the two. After the orders: `monkey` on `?fresh` and on `?demo`, then everything the pages wrote to the console.
- **Why the bot's game is stepped on.** The bot stops on the tick of the win. The click-through script ends on the next whole second. Their last states differ by those few ticks, so their fingerprints never match. At the same tick they are the same.
- **Playwright** is loaded with `require`, which finds a copy installed for the whole computer through `NODE_PATH`; `import` does not look there. If there is none, the script says so and ends with 2. The project lists no dependency (Q12).
- **The server** is `serve.mjs`, started as a child process with `PORT` set to a port the computer reports free, so never 5173 (D398). It is stopped at the end, after an error, and on Ctrl+C.
- **The comparison** walks both games and names each difference by its path, such as `buildings[27].house.tier`, with both values. A missing entry and an empty one are the same, as they are after JSON. `undo`, `undoOlder` and `redo` are compared apart (D399), as `snapshot` in `tests/helpers.js` already leaves the history out: the click-through script lays a bent road as straight drags, one undo record each. A game that differs only there passes, with a note. If all values match but the text does not, the entries are in another order; that passes with a note too.
- **The click-through script** now checks the win before it acts, in `wait` (D401). It stops with an error that carries `cannotDo: true` on a step it cannot do: `found`, `ship`, or a building on the second island (D400). The checks show such an order as "not checked". `fingerprint` moved to `compare-games.js`; the script still exports it (D405).
- **Results**: one line per check, `pass`, `FAIL` or `skip`, then a count. It ends with 0 (nothing failed), 1 (something failed) or 2 (it could not run) (D404).
- **Limits.** The page draws with no graphics card, so nothing here says how the game looks or how fast it draws. The click-through script stops at the win, so nothing after the win is checked through the buttons.
