// The comparison that tools/browser-checks.mjs uses to say whether the game
// played through the real buttons is the same as the bot's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, execute } from '../src/sim/index.js';
import { loadData } from '../src/platform/loadData.node.js';
import { compareGames, fingerprint, UNDO_KEYS } from '../tools/compare-games.js';
import { testGame, run } from './helpers.js';

const plain = (game) => JSON.parse(JSON.stringify(game.state));
const names = { names: ['buttons', 'bot'] };

test('two copies of the same game are the same', () => {
  const game = testGame();
  run(game, 300);
  const result = compareGames(plain(game), plain(game), names);
  assert.deepEqual(result, { sameWorld: true, sameUndo: true, world: [], undo: [], worldCount: 0, undoCount: 0 });
});

test('a game one tick on is different, and the tick is named', () => {
  const game = testGame();
  const before = plain(game);
  run(game, 1);
  const result = compareGames(plain(game), before, names);
  assert.equal(result.sameWorld, false);
  assert.ok(result.world.includes('tick: buttons 1, bot 0'), result.world.join('\n'));
});

test('a difference deep inside is named by its full path, with both values', () => {
  const a = { buildings: [{ id: 1, stock: { planks: 4 } }, { id: 2, stock: { planks: 5 } }] };
  const b = structuredClone(a);
  b.buildings[1].stock.planks = 6;
  assert.deepEqual(compareGames(a, b, names).world, ['buildings[1].stock.planks: buttons 5, bot 6']);
});

test('an entry on one side only, and a list of a different length, are differences', () => {
  const a = { goods: { wood: 3 }, roads: [1, 0] };
  const b = { goods: { wood: 3, fish: 2 }, roads: [1, 0, 1] };
  const result = compareGames(a, b, names);
  assert.deepEqual(result.world, ['goods.fish: buttons (none), bot 2', 'roads[2]: buttons (none), bot 1']);
});

test('a missing entry and an empty one are the same, as they are after JSON', () => {
  assert.equal(compareGames({ a: 1, closed: undefined }, { a: 1 }).sameWorld, true);
});

test('an object and a list, or a number and null, are different', () => {
  assert.equal(compareGames({ x: [] }, { x: {} }).sameWorld, false);
  assert.equal(compareGames({ x: 0 }, { x: null }).sameWorld, false);
  assert.equal(compareGames({ x: '1' }, { x: 1 }).sameWorld, false);
});

test('the order of the entries does not matter', () => {
  assert.equal(compareGames({ a: 1, b: 2 }, { b: 2, a: 1 }).sameWorld, true);
});

test('a difference only in the undo history leaves the world the same', () => {
  const a = { tick: 5, undo: { kind: 'road', tiles: [[1, 1]] }, undoOlder: [], redo: [] };
  const b = { tick: 5, undo: { kind: 'road', tiles: [[1, 1], [1, 2]] }, undoOlder: [], redo: [] };
  const result = compareGames(a, b, names);
  assert.equal(result.sameWorld, true);
  assert.equal(result.sameUndo, false);
  assert.deepEqual(result.undo, ['undo.tiles[1]: buttons (none), bot [1,2]']);
});

test('the undo keys are the ones a real game keeps its history in', () => {
  const game = testGame({ coins: 5000 });
  execute(game, { action: 'road', tiles: [[2, 2]] });
  execute(game, { action: 'road', tiles: [[3, 2]] });
  execute(game, { action: 'undo' });
  const state = plain(game);
  for (const key of UNDO_KEYS) assert.ok(key in state, `the game has no "${key}"`);
  const historyKeys = Object.keys(state).filter((key) => /undo|redo/i.test(key));
  assert.deepEqual(historyKeys.sort(), [...UNDO_KEYS].sort());
});

test('only the first few differences are listed, but all are counted', () => {
  const a = { goods: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`g${i}`, i])) };
  const b = { goods: Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`g${i}`, i + 1])) };
  const result = compareGames(a, b, { limit: 3 });
  assert.equal(result.world.length, 3);
  assert.equal(result.worldCount, 12);
});

test('long values are cut short in the text', () => {
  const [line] = compareGames({ x: 'a'.repeat(200) }, { x: 'b' }).world;
  assert.ok(line.length < 120, line);
  assert.match(line, /\.\.\./);
});

test('the comparison changes neither game', () => {
  const a = plain(createGame(loadData()));
  const b = plain(createGame(loadData()));
  b.coinsMilli += 1000;
  const copyA = JSON.stringify(a);
  const copyB = JSON.stringify(b);
  assert.equal(compareGames(a, b).worldCount, 1);
  assert.equal(JSON.stringify(a), copyA);
  assert.equal(JSON.stringify(b), copyB);
});

test('the fingerprint is the one the click-through script has always reported', () => {
  // Values from FNV-1a, the hash the script used before this file existed.
  assert.equal(fingerprint(''), '811c9dc5');
  assert.equal(fingerprint('a'), 'e40c292c');
  assert.notEqual(fingerprint('{"tick":1}'), fingerprint('{"tick":2}'));
});
