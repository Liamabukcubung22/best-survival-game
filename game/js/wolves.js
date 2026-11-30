// Emberwood — wolf AI: grey wolves spawn after dusk, stalk the survivor, and
// attack unless firelight holds them back. Campfire and torches repel them.
import { distanceBetween, clampNumber, randomInRange } from './rng.js';
import { addFloater, damagePlayer } from './state.js';

export const WOLF_ATTACK_DAMAGE = 9;
export const WOLF_ATTACK_RANGE = 46;
export const CAMPFIRE_REPEL_RADIUS = 230;
export const TORCH_REPEL_RADIUS = 130;

export function spawnNightWolves(state, rng) {
  const count = Math.min(2 + state.day, 6);
  const p = state.player;
  for (let i = 0; i < count; i++) {
    const angle = randomInRange(rng, 0, Math.PI * 2);
    const dist = randomInRange(rng, 520, 720);
    state.wolves.push({
      x: clampNumber(p.x + Math.cos(angle) * dist, 60, 2540),
      y: clampNumber(p.y + Math.sin(angle) * dist, 60, 1840),
      hp: 30,
      speed: randomInRange(rng, 96, 122),
      attackCooldown: 0,
      howlTimer: randomInRange(rng, 0.5, 3),
      state: 'stalk',
      wobble: rng() * Math.PI * 2,
    });
  }
  return count;
}

function fireRepelRadius(state) {
  let radius = 0;
  if (state.built.campfire) radius = Math.max(radius, CAMPFIRE_REPEL_RADIUS);
  if (state.built.torchesLit > 0) radius = Math.max(radius, TORCH_REPEL_RADIUS);
  return radius;
}

export function updateWolves(state, dt, rng) {
  const p = state.player;
  const repel = fireRepelRadius(state);
  const fireX = state.built.campfire ? state.built.campfire.x : p.x;
  const fireY = state.built.campfire ? state.built.campfire.y : p.y;

  for (const wolf of state.wolves) {
    wolf.attackCooldown -= dt;
    wolf.howlTimer -= dt;
    if (wolf.howlTimer <= 0) {
      wolf.howlTimer = randomInRange(rng, 6, 12);
    }
    const distToPlayer = distanceBetween(wolf.x, wolf.y, p.x, p.y);
    const distToFire = repel > 0 ? distanceBetween(wolf.x, wolf.y, fireX, fireY) : Infinity;

    if (distToFire < repel) {
      // Firelight holds: the wolf circles the edge of the light, snarling.
      wolf.state = 'repelled';
      const angle = Math.atan2(wolf.y - fireY, wolf.x - fireX) + dt * 0.45;
      wolf.x = fireX + Math.cos(angle) * (repel + 12);
      wolf.y = fireY + Math.sin(angle) * (repel + 12);
      continue;
    }

    wolf.state = 'stalk';
    const angle = Math.atan2(p.y - wolf.y, p.x - wolf.x);
    const speed = wolf.speed * (distToPlayer > 260 ? 1.25 : 1);
    wolf.x += Math.cos(angle) * speed * dt;
    wolf.y += Math.sin(angle) * speed * dt;
    wolf.wobble += dt * 6;

    if (distToPlayer < WOLF_ATTACK_RANGE && wolf.attackCooldown <= 0) {
      wolf.attackCooldown = 1.4;
      damagePlayer(state, WOLF_ATTACK_DAMAGE, 'wolf bite');
    }
  }
}

// The axe swing: wolves in front of the player take a hit and are knocked back.
export function swingAxeAtWolves(state) {
  const p = state.player;
  if (p.swingCooldown > 0) return 0;
  p.swingTimer = 0.28;
  p.swingCooldown = 0.55;
  p.stamina = clampNumber(p.stamina - 6, 0, 100);
  let hits = 0;
  for (const wolf of state.wolves) {
    const d = distanceBetween(wolf.x, wolf.y, p.x, p.y);
    const inFront = (wolf.x - p.x) * p.facing > -20;
    if (d < 92 && inFront) {
      wolf.hp -= 14;
      hits++;
      const away = Math.atan2(wolf.y - p.y, wolf.x - p.x);
      wolf.x += Math.cos(away) * 46;
      wolf.y += Math.sin(away) * 46;
      addFloater(state, wolf.x, wolf.y - 30, '-14', '#ffd98a');
    }
  }
  const before = state.wolves.length;
  state.wolves = state.wolves.filter((w) => w.hp > 0);
  const slain = before - state.wolves.length;
  if (slain > 0) {
    state.wolvesSlain += slain;
    addFloater(state, p.x, p.y - 52, `Wolf driven off! +${slain}`, '#7ee081');
  }
  return hits;
}

// Wolves that stayed repelled by firelight all night give up at dawn.
export function clearWolvesAtDawn(state) {
  const drivenOff = state.wolves.length;
  state.wolvesDrivenOff += drivenOff;
  state.wolves = [];
  return drivenOff;
}
