// Emberwood — main: wires the world, the loop, the input and the screens together.
// URL modes: ?shot=day|night|craft|dawn stages a frozen scene for screenshots,
// ?selftest=1 runs the scripted playthrough, ?seed= picks the world seed.
import { hashSeed, mulberry32, clampNumber, distanceBetween } from './rng.js';
import { generateWorld, nearestGatherableNode, harvestNode, updateNodeRegrowth, isSolidNode, WORLD_WIDTH, WORLD_HEIGHT } from './world.js';
import { createGameState, advanceClock, drainVitals, craftRecipe, eatItem, addItem, addFloater, addMessage, isNight, phaseOf, RECIPES } from './state.js';
import { spawnNightWolves, updateWolves, swingAxeAtWolves, clearWolvesAtDawn } from './wolves.js';
import { SoundEngine } from './audio.js';
import { drawWorld, updateHud, gatherPrompt, showGatherHint } from './render.js';
import { createInput } from './input.js';
import { runSelfTest, showSelfTestResult } from './selftest.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const seedText = params.get('seed') || 'emberwood-1';
const rng = mulberry32(hashSeed(seedText));

const world = generateWorld(seedText);
const state = createGameState(seedText);
const sound = new SoundEngine();
const input = createInput(canvas);

const PLAYER_SPEED = 210;
const SPRINT_MULTIPLIER = 1.55;
const PLAYER_RADIUS = 20;

// ---- staged screenshot poses (?shot=...) ----
const shotMode = params.get('shot');
if (shotMode) stageShot(shotMode);

if (params.get('selftest') === '1') {
  const result = runSelfTest();
  showSelfTestResult(result);
}

document.getElementById('start-btn').addEventListener('click', startGame);
document.getElementById('restart-btn').addEventListener('click', () => window.location.reload());
for (const key of Object.keys(RECIPES)) {
  document.getElementById(`craft-${key}`).addEventListener('click', () => tryCraft(key));
}
canvas.addEventListener('mousedown', () => {
  if (state.status === 'playing') {
    sound.ensure();
    swingAxeAtWolves(state);
    sound.playChop();
  }
});
window.addEventListener('keydown', () => {
  if (state.status === 'playing') sound.startMusic();
});

function startGame() {
  document.getElementById('title-screen').classList.add('hidden');
  document.getElementById('hud').classList.remove('hidden');
  state.status = 'playing';
  sound.ensure();
  sound.startMusic();
  addMessage(state, 'Gather wood, stone, berries and fiber before dark.');
}

function tryCraft(key) {
  if (state.status !== 'playing') return;
  const msg = craftRecipe(state, key);
  if (msg) {
    addMessage(state, msg);
    sound.playCraft();
    burstParticles(state.player.x, state.player.y, '#ffd23e', 10);
  }
}

function burstParticles(x, y, color, count) {
  for (let i = 0; i < count; i++) {
    const angle = rng() * Math.PI * 2;
    const speed = 40 + rng() * 90;
    state.particles.push({
      x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 30,
      life: 0.7, maxLife: 0.7, size: 2 + rng() * 3, color,
    });
  }
}

function stageShot(mode) {
  // A frozen, fully dressed scene: HUD on, title off, clock stopped.
  state.status = 'playing';
  state.frozen = true;
  document.getElementById('title-screen').classList.add('hidden');
  document.getElementById('hud').classList.remove('hidden');
  const p = state.player;
  p.x = 1300;
  p.y = 950;
  p.facing = 1;

  if (mode === 'day') {
    // Mid-morning: wood and berries already gathered, campfire built, shelter up.
    state.clock = 0.22;
    addItem(state, 'wood', 9);
    addItem(state, 'stone', 6);
    addItem(state, 'berry', 5);
    addItem(state, 'fiber', 4);
    state.built.campfire = { x: p.x + 90, y: p.y + 60, lit: true };
    state.built.shelter = { x: p.x - 130, y: p.y - 50 };
    state.gathered = 24;
    state.crafted = 2;
    addMessage(state, 'Campfire built — gather more before night falls.');
  } else if (mode === 'night') {
    // Deep night: wolves closing in, held back by the campfire's light.
    state.clock = 0.72;
    state.day = 2;
    state.nightsSurvived = 1;
    addItem(state, 'wood', 4);
    addItem(state, 'stone', 2);
    addItem(state, 'berry', 3);
    addItem(state, 'fiber', 2);
    addItem(state, 'torch', 1);
    state.built.torchesLit = 1;
    state.built.campfire = { x: p.x + 80, y: p.y + 50, lit: true };
    state.built.shelter = { x: p.x - 130, y: p.y - 50 };
    p.hp = 78;
    p.hunger = 64;
    state.wolves = [
      { x: p.x + 250, y: p.y - 120, hp: 30, speed: 110, attackCooldown: 0, howlTimer: 2, state: 'repelled', wobble: 0 },
      { x: p.x + 290, y: p.y + 140, hp: 30, speed: 110, attackCooldown: 0, howlTimer: 1, state: 'repelled', wobble: 1 },
      { x: p.x - 260, y: p.y + 90, hp: 22, speed: 110, attackCooldown: 0, howlTimer: 3, state: 'stalk', wobble: 2 },
      { x: p.x + 420, y: p.y - 40, hp: 30, speed: 110, attackCooldown: 0, howlTimer: 2, state: 'stalk', wobble: 3 },
    ];
    addMessage(state, 'Wolves are hunting — stay near the fire!');
  } else if (mode === 'craft') {
    // Late afternoon at the camp: full pockets, crafting a meal at the fire.
    state.clock = 0.48;
    addItem(state, 'wood', 12);
    addItem(state, 'stone', 8);
    addItem(state, 'berry', 7);
    addItem(state, 'fiber', 6);
    addItem(state, 'meal', 1);
    state.built.campfire = { x: p.x + 90, y: p.y + 60, lit: true };
    state.built.shelter = { x: p.x - 130, y: p.y - 50 };
    state.gathered = 41;
    state.crafted = 3;
    p.hunger = 82;
    addMessage(state, 'Cooked a meal at the campfire (+45 hunger).');
  } else {
    // Dawn of day 3: the night is survived, shelter and fire still standing.
    state.clock = 0.06;
    state.day = 3;
    state.nightsSurvived = 2;
    addItem(state, 'wood', 6);
    addItem(state, 'stone', 4);
    addItem(state, 'berry', 2);
    addItem(state, 'fiber', 3);
    addItem(state, 'meal', 2);
    state.built.campfire = { x: p.x + 90, y: p.y + 60, lit: true };
    state.built.shelter = { x: p.x - 130, y: p.y - 50 };
    state.gathered = 58;
    state.crafted = 4;
    state.wolvesDrivenOff = 5;
    p.hp = 92;
    p.hunger = 71;
    addMessage(state, 'Dawn of Day 3 — you survived another night!');
  }
}

// ---- per-frame update ----

function movePlayer(dt) {
  const p = state.player;
  let dx = 0;
  let dy = 0;
  if (input.isDown('w', 'arrowup')) dy -= 1;
  if (input.isDown('s', 'arrowdown')) dy += 1;
  if (input.isDown('a', 'arrowleft')) dx -= 1;
  if (input.isDown('d', 'arrowright')) dx += 1;
  const sprinting = input.isDown('shift') && p.stamina > 1 && (dx !== 0 || dy !== 0);
  p.moving = dx !== 0 || dy !== 0;
  if (!p.moving) return sprinting;
  const len = Math.hypot(dx, dy);
  const speed = PLAYER_SPEED * (sprinting ? SPRINT_MULTIPLIER : 1);
  const nx = p.x + (dx / len) * speed * dt;
  const ny = p.y + (dy / len) * speed * dt;
  if (dx !== 0) p.facing = dx > 0 ? 1 : -1;
  // Slide along solid trees and rocks instead of sticking to them.
  if (!collidesWithSolid(nx, p.y)) p.x = nx;
  if (!collidesWithSolid(p.x, ny)) p.y = ny;
  p.x = clampNumber(p.x, 30, WORLD_WIDTH - 30);
  p.y = clampNumber(p.y, 30, WORLD_HEIGHT - 30);
  return sprinting;
}

function collidesWithSolid(x, y) {
  for (const node of world.nodes) {
    if (!isSolidNode(node)) continue;
    if (distanceBetween(x, y, node.x, node.y) < PLAYER_RADIUS + 22) return true;
  }
  const pond = world.pond;
  const px = (x - pond.x) / pond.rx;
  const py = (y - pond.y) / pond.ry;
  return px * px + py * py < 0.85;
}

function tryGather() {
  const p = state.player;
  if (p.gatherCooldown > 0) return;
  const node = nearestGatherableNode(world, p.x, p.y);
  if (!node) return;
  p.gatherCooldown = 0.45;
  const got = harvestNode(node);
  if (!got) return;
  addItem(state, got.item, got.count);
  state.gathered += got.count;
  addFloater(state, node.x, node.y - 40, `+${got.count} ${got.item}`, '#ffe9a8');
  burstParticles(node.x, node.y - 10, node.kind === 'tree' ? '#7ee081' : '#ffd23e', 8);
  sound.playChop();
  sound.playPickup();
}

function update(dt) {
  if (state.status !== 'playing' || state.frozen) return;
  const sprinting = movePlayer(dt);
  drainVitals(state, dt, sprinting);
  updateNodeRegrowth(world, dt);

  if (input.wasPressed('e')) tryGather();
  if (input.wasPressed(' ') || input.mouse.clicked) {
    const hits = swingAxeAtWolves(state);
    sound.playChop();
    if (hits > 0) addMessage(state, `Axe hit a wolf (${hits} hit${hits > 1 ? 's' : ''})!`);
  }
  if (input.wasPressed('q')) {
    const msg = eatItem(state, 'berry');
    if (msg) { addMessage(state, msg); sound.playEat(); }
  }
  if (input.wasPressed('r')) {
    const msg = eatItem(state, 'meal');
    if (msg) { addMessage(state, msg); sound.playEat(); }
  }

  const wasNight = isNight(state.clock);
  const prevClock = state.clock;
  advanceClock(state, dt);
  if (!wasNight && isNight(state.clock) && state.nightSpawnedForDay !== state.day) {
    state.nightSpawnedForDay = state.day;
    const count = spawnNightWolves(state, rng);
    addMessage(state, `Night falls — ${count} wolves are hunting!`);
    sound.playWolfHowl();
  }
  if (wasNight && !isNight(state.clock) && prevClock > 0.55) {
    const driven = clearWolvesAtDawn(state);
    if (driven > 0) addMessage(state, `Dawn breaks — ${driven} wolves slink away.`);
  }
  updateWolves(state, dt, rng);

  // Particles and floating texts age out.
  for (const pt of state.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 60 * dt;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  for (const f of state.floaters) {
    f.life -= dt;
    f.y -= 26 * dt;
  }
  state.floaters = state.floaters.filter((f) => f.life > 0);

  if (state.status === 'won' || state.status === 'dead') showEndScreen();
}

function showEndScreen() {
  const p = state.player;
  document.getElementById('hud').classList.add('hidden');
  const end = document.getElementById('end-screen');
  end.classList.remove('hidden');
  const won = state.status === 'won';
  document.getElementById('end-title').textContent = won ? '🌅 You survived Emberwood!' : '💀 The forest claims another';
  document.getElementById('end-text').textContent = won
    ? 'Five nights of wolves, hunger and cold — and you are still standing by your fire when the sixth dawn breaks. Ryn the Forager lives to tell the tale.'
    : `Night ${state.day} was your last. The wolves circle your cold campfire as the forest goes quiet. Gather faster, build sooner, and try again.`;
  document.getElementById('end-stats').innerHTML =
    `Days survived: <b>${won ? 5 : state.day - 1}</b> &nbsp;·&nbsp; Resources gathered: <b>${state.gathered}</b><br>` +
    `Things crafted: <b>${state.crafted}</b> &nbsp;·&nbsp; Wolves slain: <b>${state.wolvesSlain}</b> &nbsp;·&nbsp; Wolves driven off: <b>${state.wolvesDrivenOff}</b><br>` +
    `Health: <b>${Math.ceil(p.hp)}</b> &nbsp;·&nbsp; Hunger: <b>${Math.ceil(p.hunger)}</b>`;
  if (won) sound.playWinChime();
  else sound.playHurt();
}

// ---- main loop ----

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  update(dt);
  drawWorld(ctx, state, world, now);
  updateHud(state);
  showGatherHint(state.status === 'playing' ? gatherPrompt(state, world) : null);
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
