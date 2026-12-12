// Compares two games, given as plain data (a game's state after
// JSON.parse(JSON.stringify(state))). tools/browser-checks.mjs uses it to
// compare the game played through the real buttons with the bot's game at the
// same tick, and to say where they part if they do.
//
// The undo history is kept apart from the rest of the game. The click-through
// script drags a bent road as several straight stretches, where the bot lays
// it in one command, so the two undo lists can differ while the towns are the
// same (DECISIONS.md D399). Everything else must match exactly.
//
// Pure: no browser, no files. Tested in tests/compare-games.test.js.

// The parts of a game that hold the undo and redo history (src/sim/undo.js).
export const UNDO_KEYS = ['undo', 'undoOlder', 'redo'];

// Returns { sameWorld, sameUndo, world, undo, worldCount, undoCount }.
// `world` and `undo` list the first `limit` differences of each kind, as text
// such as "buildings[12].stock.planks: buttons 4, bot 5". The counts say how
// many there are in all. A missing entry and an empty one (undefined) are the
// same, as they are once a game has been through JSON.
export function compareGames(a, b, { names = ['first', 'second'], limit = 5 } = {}) {
  const found = { world: [], undo: [] };
  const counts = { world: 0, undo: 0 };
  const note = (kind, path, x, y) => {
    counts[kind]++;
    if (found[kind].length < limit) found[kind].push(`${path}: ${names[0]} ${show(x)}, ${names[1]} ${show(y)}`);
  };
  const walk = (kind, x, y, path) => {
    if (isObject(x) && isObject(y) && Array.isArray(x) === Array.isArray(y)) {
      const keys = Array.isArray(x)
        ? Array.from({ length: Math.max(x.length, y.length) }, (_, i) => i)
        : [...new Set([...Object.keys(x), ...Object.keys(y)])];
      for (const key of keys) walk(kind, x[key], y[key], Array.isArray(x) ? `${path}[${key}]` : path ? `${path}.${key}` : key);
    } else if (!Object.is(x, y)) {
      note(kind, path, x, y);
    }
  };
  const top = isObject(a) && isObject(b) ? [...new Set([...Object.keys(a), ...Object.keys(b)])] : null;
  if (!top) walk('world', a, b, '(the whole game)');
  else for (const key of top) walk(UNDO_KEYS.includes(key) ? 'undo' : 'world', a[key], b[key], key);
  return {
    sameWorld: counts.world === 0,
    sameUndo: counts.undo === 0,
    world: found.world,
    undo: found.undo,
    worldCount: counts.world,
    undoCount: counts.undo,
  };
}

// A short number that changes if anything in the text changes (the FNV-1a hash).
// The click-through script reports one for the whole game.
export function fingerprint(text) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function isObject(value) {
  return value !== null && typeof value === 'object';
}

function show(value) {
  if (value === undefined) return '(none)';
  const text = JSON.stringify(value);
  return text.length > 80 ? `${text.slice(0, 77)}...` : text;
}
