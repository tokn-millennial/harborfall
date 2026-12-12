// The browser checks from CLAUDE.md, run in a browser with no window, with a
// pass or a fail for each. Until Phase 37 a helper pasted them into the
// browser's console by hand.
//
//   node tools/browser-checks.mjs                          everything (about half a minute)
//   node tools/browser-checks.mjs --order village          one build order, then the random input
//   node tools/browser-checks.mjs --actions 5000 --seed 3  more random input, or another seed
//
// What it checks:
//   1. Every build order in tools/bot/orders, played through the real buttons
//      (tools/ui-playthrough.js) on ?fresh&paused. The bot then plays the same
//      order with no screen, its game is stepped to the same tick, and the two
//      games must be the same (tools/compare-games.js).
//   2. Thousands of random clicks and keys (tools/ui-monkey.js) on ?fresh and
//      on ?demo. No errors allowed.
//   3. The browser's console, on every page it opened. No errors allowed.
// It ends with 0 if nothing failed, 1 if something failed, and 2 if it could
// not run at all.
//
// It needs Playwright, a tool that drives a browser. By the owner's choice
// (DECISIONS.md Q12) the project does not list it: this script uses it only
// where it is already installed, as on Claude's cloud computers. Elsewhere it
// says so and stops. The game itself never needs it.
//
// It starts its own copy of the game server on a free port, never 5173, so a
// server the owner started is never touched, and stops it at the end. The
// pages it opens (?fresh and ?demo) never save, so no saved game is at risk.
//
// It cannot judge how the game looks, sounds or how fast it draws: the browser
// here draws with no graphics card. A person must still look and listen.

import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadData } from '../src/platform/loadData.node.js';
import { createGame, step } from '../src/sim/index.js';
import { runBot } from './bot/bot.js';
import { compareGames, fingerprint } from './compare-games.js';

const ORDERS = new URL('./bot/orders/', import.meta.url);
const SERVER_SCRIPT = fileURLToPath(new URL('../serve.mjs', import.meta.url));
const OWNER_PORT = 5173;
const WINDOW = { width: 1600, height: 900 }; // D403
const MAX_MINUTES = 90; // the bot's own limit (tools/bot/bot.js), given to both (D402)
const CHECK_SECONDS = 300; // a check that takes longer than this is stopped
const PAGE_SECONDS = 60; // how long a page may take to start

const USAGE = `Runs the browser checks in a browser with no window.

  node tools/browser-checks.mjs                          everything
  node tools/browser-checks.mjs --order village          one build order, then the random input
  node tools/browser-checks.mjs --actions 5000 --seed 3  more random input, or another seed

Build orders: ${orderNames().join(', ')}.`;

// ---- what to run ----------------------------------------------------------
const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h')) {
  console.log(USAGE);
  process.exit(0);
}
const options = readOptions(args);
if (options.problem) {
  console.log(`${options.problem}\n\n${USAGE}`);
  process.exit(2);
}

const playwright = loadPlaywright();
if (!playwright) {
  console.log([
    'The browser checks need Playwright, a tool that drives a browser. It is not installed on this computer.',
    'By the owner\'s choice (DECISIONS.md Q12) the project does not install it, and the game never needs it.',
    'Run the two checks by hand instead, as HANDOFF.md section 4 describes.',
    'Ask the owner before you install Playwright here.',
  ].join('\n'));
  process.exit(2);
}

// ---- run them -------------------------------------------------------------
const results = [];
const consoleErrors = [];
const startedAt = Date.now();
let server = null;
let browser = null;
// Ctrl+C: stop the server and the browser before ending.
process.on('SIGINT', async () => {
  server?.stop();
  await browser?.close().catch(() => {});
  process.exit(130);
});

try {
  server = await startServer();
  try {
    browser = await playwright.chromium.launch();
  } catch (error) {
    throw new Error(`Playwright is installed, but it could not start its browser. ${firstLine(error.message)}`);
  }
  console.log(`Harborfall browser checks. Chromium ${browser.version()}, no window, ${WINDOW.width} x ${WINDOW.height}. The game is served on port ${server.port}.\n`);

  for (const name of options.orders) await checkOrder(name);
  await checkRandom('?fresh');
  await checkRandom('?demo');
  if (consoleErrors.length === 0) report('pass', 'Browser console', 'no errors on any page.');
  else report('FAIL', 'Browser console', `${consoleErrors.length} error(s). ${consoleErrors.slice(0, 5).join(' | ')}`);
} catch (error) {
  console.log(`Could not run the checks: ${error.message}`);
  process.exitCode = 2;
} finally {
  await browser?.close().catch(() => {});
  server?.stop();
}

if (process.exitCode !== 2) {
  const count = (status) => results.filter((r) => r.status === status).length;
  const seconds = Math.round((Date.now() - startedAt) / 1000);
  console.log(`\n${count('pass')} passed, ${count('FAIL')} failed, ${count('skip')} not checked. ${seconds} seconds.`);
  process.exitCode = count('FAIL') > 0 ? 1 : 0;
}

// ---- the checks -----------------------------------------------------------

// One build order through the real buttons, then compared with the bot's game.
async function checkOrder(name) {
  const title = `Buttons, ${name} order`;
  const order = JSON.parse(readFileSync(new URL(`${name}.json`, ORDERS), 'utf8'));
  const query = `?fresh&paused${order.scenario ? `&scenario=${encodeURIComponent(order.scenario)}` : ''}`;
  let page = null;
  try {
    page = await openPage(`${name} order`, query);
    const out = await withTimeout(page.evaluate(async ({ name, maxMinutes }) => {
      const h = window.harborfall;
      const { playThroughUi } = await import('/tools/ui-playthrough.js');
      try {
        const result = await playThroughUi(h, name, { maxMinutes });
        return { result, tick: h.game.state.tick, state: JSON.stringify(h.game.state) };
      } catch (error) {
        return { error: String(error?.message ?? error), cannotDo: error?.cannotDo === true, tick: h.game.state.tick };
      }
    }, { name, maxMinutes: MAX_MINUTES }), CHECK_SECONDS, `The ${name} order`);

    const data = loadData();
    const game = createGame(data, { scenario: order.scenario ?? null });
    const minute = (tick) => (tick / game.rules.ticksPerMinute).toFixed(1);
    if (out.cannotDo) return report('skip', title, `not checked. ${out.error} It stopped at minute ${minute(out.tick)}. (D400)`);
    if (out.error) return report('FAIL', title, `${out.error} (at minute ${minute(out.tick)})`);
    const played = out.result;
    if (played.startedAtTick !== 0) return report('FAIL', title, `it began at tick ${played.startedAtTick}, not 0, so it cannot be compared with the bot.`);
    if (!played.won) return report('FAIL', title, 'it did not win.');
    if (!played.winScreenShown) return report('FAIL', title, `it won at ${played.wonAtMinutes} minutes, but the win screen did not show.`);

    // The bot's game. The click-through script stops at the win, so the bot
    // does too, even for an order that asks to play on. Up to the win the bot
    // plays the same either way. Then its game is stepped to the same tick.
    runBot(game, { ...order, pastWin: false }, { maxMinutes: MAX_MINUTES });
    if (game.state.tick > out.tick) {
      return report('FAIL', title, `the bot's game went on past the click-through game's end (tick ${game.state.tick} against ${out.tick}).`);
    }
    while (game.state.tick < out.tick) step(game);
    const botText = JSON.stringify(game.state);
    const diff = compareGames(JSON.parse(out.state), JSON.parse(botText), { names: ['buttons', 'bot'], limit: 3 });

    const won = `won at ${played.wonAtMinutes} minutes`;
    const afterWin = order.pastWin ? ' Played to the win only; the order\'s steps after the win are not played through the buttons.' : '';
    if (!diff.sameWorld) {
      return report('FAIL', title, `${won}, but the game is not the bot's at the same tick. ${diff.worldCount} difference(s), the first: ${diff.world.join('; ')}`);
    }
    if (!diff.sameUndo) {
      return report('pass', title, `${won}, the same town as the bot's. Only the undo history differs (D399), in ${diff.undoCount} place(s), the first: ${diff.undo[0]}.${afterWin}`);
    }
    const exact = fingerprint(out.state) === fingerprint(botText) ? '' : ' (the same values, with entries in another order)';
    return report('pass', title, `${won}, the same game as the bot's${exact}.${afterWin}`);
  } catch (error) {
    return report('FAIL', title, firstLine(error.message));
  } finally {
    await page?.close().catch(() => {});
  }
}

// Random clicks and keys on one page.
async function checkRandom(query) {
  const title = `Random input on ${query}`;
  const { actions, seed } = options;
  let page = null;
  try {
    page = await openPage(query, query);
    const out = await withTimeout(page.evaluate(async ({ actions, seed }) => {
      const { monkey } = await import('/tools/ui-monkey.js');
      window.harborfall.ui.frame(0);
      const r = monkey(window.harborfall, { actions, seed });
      return { actionsDone: r.actionsDone, errors: r.errors, buildings: r.buildings, gameMinutes: r.gameMinutes };
    }, { actions, seed }), CHECK_SECONDS, title);
    if (out.errors.length > 0) return report('FAIL', title, `${out.errors.length} error(s) in ${out.actionsDone} actions, seed ${seed}. The first: ${out.errors[0]}`);
    if (out.actionsDone !== actions) return report('FAIL', title, `it stopped after ${out.actionsDone} of ${actions} actions.`);
    return report('pass', title, `${actions} actions, seed ${seed}, no errors. It ended at minute ${out.gameMinutes} with ${out.buildings} buildings.`);
  } catch (error) {
    return report('FAIL', title, firstLine(error.message));
  } finally {
    await page?.close().catch(() => {});
  }
}

// ---- helpers --------------------------------------------------------------

function report(status, title, detail) {
  results.push({ status, title, detail });
  console.log(`${status.padEnd(4)}  ${title}: ${detail}`);
}

// A new page at the given address, once the game in it has started. Every
// error in its console is kept for the last check.
async function openPage(label, query) {
  const page = await browser.newPage({ viewport: WINDOW });
  page.on('pageerror', (error) => consoleErrors.push(`${label}: ${firstLine(error.message)}`));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(`${label}: ${firstLine(message.text())}`);
  });
  page.on('crash', () => consoleErrors.push(`${label}: the page crashed`));
  await page.goto(`${server.base}/${query}`);
  try {
    await page.waitForFunction(() => window.harborfall?.game, null, { timeout: PAGE_SECONDS * 1000 });
  } catch {
    throw new Error(`the page ${query} did not start the game within ${PAGE_SECONDS} seconds.`);
  }
  return page;
}

// A copy of the game server on a port the computer says is free (D398).
async function startServer() {
  const port = await freePort();
  if (port === OWNER_PORT) throw new Error(`the free port was ${OWNER_PORT}, which is kept for the owner's own server.`);
  const child = spawn(process.execPath, [SERVER_SCRIPT], { env: { ...process.env, PORT: String(port) }, stdio: ['ignore', 'pipe', 'pipe'] });
  let said = '';
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`the game server did not start within 10 seconds. It said: ${said.trim() || 'nothing'}`)), 10_000);
    const listen = (chunk) => {
      said += chunk;
      if (said.includes(`:${port}`)) {
        clearTimeout(timer);
        resolve();
      }
    };
    child.stdout.on('data', listen);
    child.stderr.on('data', listen);
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`the game server stopped (code ${code}). It said: ${said.trim() || 'nothing'}`));
    });
  });
  return { port, base: `http://127.0.0.1:${port}`, stop: () => child.kill() };
}

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

// Playwright where it is installed, or null. require() also finds a copy
// installed for the whole computer (through NODE_PATH), which import() does not.
function loadPlaywright() {
  try {
    return createRequire(import.meta.url)('playwright');
  } catch (error) {
    if (error.code === 'MODULE_NOT_FOUND' && error.message.includes("'playwright'")) return null;
    throw error;
  }
}

function withTimeout(promise, seconds, what) {
  let timer;
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} took longer than ${seconds} seconds and was stopped.`)), seconds * 1000);
  });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

function orderNames() {
  const names = readdirSync(ORDERS).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort();
  // The standard order first: it is the one the balance gate is about.
  return ['standard', ...names.filter((n) => n !== 'standard')].filter((n) => names.includes(n));
}

function readOptions(list) {
  const known = ['--order', '--actions', '--seed'];
  const value = (name) => {
    const i = list.indexOf(name);
    return i >= 0 ? list[i + 1] : undefined;
  };
  const stray = list.find((a, i) => !known.includes(a) && !known.includes(list[i - 1]));
  if (stray) return { problem: `Not understood: ${stray}` };
  const empty = known.find((name) => list.includes(name) && (value(name) === undefined || value(name).startsWith('--')));
  if (empty) return { problem: `${empty} needs a value after it.` };
  const order = value('--order');
  if (order !== undefined && !orderNames().includes(order)) return { problem: `There is no build order called "${order}".` };
  const whole = (text, fallback) => {
    if (text === undefined) return fallback;
    const n = Number(text);
    return Number.isInteger(n) && n > 0 ? n : NaN;
  };
  const actions = whole(value('--actions'), 2500);
  const seed = whole(value('--seed'), 1);
  if (Number.isNaN(actions)) return { problem: '--actions needs a whole number above 0.' };
  if (Number.isNaN(seed)) return { problem: '--seed needs a whole number above 0.' };
  return { orders: order ? [order] : orderNames(), actions, seed };
}

function firstLine(text) {
  return String(text).split('\n')[0];
}
