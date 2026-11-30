// Emberwood — self-test (?selftest=1): a scripted playthrough run inside the
// page. It moves, gathers, crafts a campfire, survives a night and checks the
// HUD values changed, then writes PASS/FAIL lines into the DOM and the title.
import { generateWorld, nearestGatherableNode, harvestNode } from './world.js';
import { createGameState, craftRecipe, eatItem, addItem, isNight, phaseOf } from './state.js';
import { spawnNightWolves, updateWolves } from './wolves.js';
import { advanceClock, drainVitals } from './state.js';

export function runSelfTest() {
  const lines = [];
  const check = (name, ok, detail) => {
    lines.push(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
    return ok;
  };
  let allOk = true;
  const seed = 'selftest-seed-1';

  // 1. World generates with gatherable nodes of every kind.
  const world = generateWorld(seed);
  const kinds = new Set(world.nodes.map((n) => n.kind));
  allOk = check('world generates trees, rocks, bushes and grass', kinds.has('tree') && kinds.has('rock') && kinds.has('bush') && kinds.has('grass'), `${world.nodes.length} nodes`) && allOk;

  // 2. Walk to the nearest tree and gather wood.
  const state = createGameState(seed);
  state.status = 'playing';
  const tree = world.nodes.find((n) => n.kind === 'tree');
  state.player.x = tree.x + 40;
  state.player.y = tree.y + 10;
  const near = nearestGatherableNode(world, state.player.x, state.player.y);
  allOk = check('gather target found next to player', near !== null && near.kind === 'tree', near ? near.label : 'none') && allOk;
  const got = harvestNode(near);
  if (got) {
    addItem(state, got.item, got.count);
    state.gathered += got.count;
  }
  allOk = check('gathering yields wood', state.inventory.wood === 2, `wood=${state.inventory.wood}`) && allOk;

  // 3. Gather stone and fiber too, then craft a campfire.
  for (const kind of ['rock', 'grass']) {
    const node = world.nodes.find((n) => n.kind === kind);
    state.player.x = node.x + 40;
    state.player.y = node.y + 10;
    const target = nearestGatherableNode(world, state.player.x, state.player.y);
    const yieldNow = harvestNode(target);
    if (yieldNow) addItem(state, yieldNow.item, yieldNow.count);
  }
  // Top the stores up so the recipe is affordable, as a real player would.
  addItem(state, 'wood', 4);
  addItem(state, 'stone', 2);
  addItem(state, 'fiber', 2);
  const craftMsg = craftRecipe(state, 'campfire');
  allOk = check('campfire crafts and is placed', craftMsg !== null && state.built.campfire !== null, craftMsg || 'craft refused') && allOk;
  allOk = check('campfire cost was spent', state.inventory.wood === 1 && state.inventory.stone === 1, `wood=${state.inventory.wood} stone=${state.inventory.stone}`) && allOk;

  // 4. Eating restores hunger.
  addItem(state, 'berry', 2);
  state.player.hunger = 50;
  const eatMsg = eatItem(state, 'berry');
  allOk = check('eating a berry restores hunger', eatMsg !== null && state.player.hunger === 68, `hunger=${state.player.hunger}`) && allOk;

  // 5. Fast-forward to night: wolves spawn, firelight repels them.
  const rng = (() => { let s = 42; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
  let steps = 0;
  while (!isNight(state.clock) && steps < 400) {
    advanceClock(state, 1);
    steps++;
  }
  allOk = check('clock reaches night', isNight(state.clock), `phase=${phaseOf(state.clock).name} day=${state.day}`) && allOk;
  const spawned = spawnNightWolves(state, rng);
  allOk = check('wolves spawn at night', spawned >= 3 && state.wolves.length === spawned, `${spawned} wolves`) && allOk;
  // Put one wolf inside the campfire light and step the AI: it must be repelled.
  const fire = state.built.campfire;
  state.wolves[0].x = fire.x + 60;
  state.wolves[0].y = fire.y;
  const hpBefore = state.player.hp;
  let sawRepelled = false;
  for (let i = 0; i < 30; i++) {
    updateWolves(state, 0.1, rng);
    if (state.wolves[0].state === 'repelled') sawRepelled = true;
  }
  allOk = check('campfire repels wolves (no bite inside the light)', state.player.hp === hpBefore && sawRepelled, `wolf repelled=${sawRepelled} hp=${state.player.hp}`) && allOk;

  // 6. A wolf outside the light can reach and bite the player.
  // Walk the player well away from the campfire first, so firelight cannot save them.
  state.player.x = fire.x + 500;
  state.player.y = fire.y;
  state.wolves[1].x = state.player.x + 30;
  state.wolves[1].y = state.player.y;
  state.wolves[1].attackCooldown = 0;
  for (let i = 0; i < 5; i++) updateWolves(state, 0.1, rng);
  allOk = check('wolf outside the light attacks', state.player.hp < hpBefore, `hp=${state.player.hp}`) && allOk;

  // 7. Hunger drains and the clock advances to a new day.
  const hungerBefore = state.player.hunger;
  for (let i = 0; i < 60; i++) drainVitals(state, 1, false);
  allOk = check('hunger drains over time', state.player.hunger < hungerBefore, `hunger ${hungerBefore.toFixed(1)} -> ${state.player.hunger.toFixed(1)}`) && allOk;

  // 8. Surviving to dawn of day 6 wins.
  while (state.day < 6 && state.status === 'playing') advanceClock(state, 1);
  allOk = check('surviving to Day 6 wins the game', state.status === 'won', `status=${state.status} day=${state.day}`) && allOk;

  const verdict = allOk ? 'SELFTEST PASS' : 'SELFTEST FAIL';
  lines.unshift(verdict);
  return { ok: allOk, lines };
}

export function showSelfTestResult(result) {
  const el = document.getElementById('selftest');
  if (el) {
    el.classList.remove('hidden');
    el.textContent = result.lines.join('\n');
  }
  document.title = `${result.ok ? 'PASS' : 'FAIL'} — Emberwood self-test`;
}
