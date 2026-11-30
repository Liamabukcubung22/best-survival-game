// Emberwood — game state: vitals, inventory, crafting recipes, day/night clock
// and win/lose rules. Every other module reads or mutates this one object.
import { clampNumber } from './rng.js';

export const DAY_LENGTH_SECONDS = 150;
export const NIGHTS_TO_WIN = 5;
export const MAX_VITAL = 100;

export const RECIPES = {
  campfire: { name: 'Campfire', cost: { wood: 5, stone: 3 }, needsFire: false },
  shelter: { name: 'Shelter', cost: { wood: 8, fiber: 4 }, needsFire: false },
  torch: { name: 'Torch', cost: { wood: 2, fiber: 1 }, needsFire: false },
  meal: { name: 'Cooked meal', cost: { berry: 3 }, needsFire: true },
};

export const ITEM_LABELS = {
  wood: 'Wood',
  stone: 'Stone',
  berry: 'Berry',
  fiber: 'Fiber',
  meal: 'Meal',
  torch: 'Torch',
};

export function createGameState(seedText) {
  return {
    seed: seedText,
    day: 1,
    clock: 0.08, // fraction of the day; 0.08 = just after dawn
    elapsed: 0,
    status: 'title', // title | playing | won | dead
    player: {
      x: 1300, y: 950, facing: 1, moving: false,
      hp: MAX_VITAL, hunger: MAX_VITAL, stamina: MAX_VITAL,
      swingTimer: 0, swingCooldown: 0, gatherCooldown: 0, hurtFlash: 0,
    },
    inventory: { wood: 0, stone: 0, berry: 0, fiber: 0, meal: 0, torch: 0 },
    built: { campfire: null, shelter: null, torchesLit: 0 },
    wolves: [],
    floaters: [],
    particles: [],
    messages: [],
    gathered: 0,
    crafted: 0,
    wolvesDrivenOff: 0,
    wolvesSlain: 0,
    nightsSurvived: 0,
    nightSpawnedForDay: 0,
    wolvesWarned: false,
    frozen: false, // staged screenshot mode: the world holds still
    muted: false,
  };
}

// Day phases from the clock fraction, with a display name and a light level
// (1 = full daylight, 0 = deep night) used by the renderer.
export function phaseOf(clock) {
  if (clock < 0.08) return { name: 'Dawn', light: 0.55 };
  if (clock < 0.45) return { name: 'Day', light: 1 };
  if (clock < 0.55) return { name: 'Dusk', light: 0.55 };
  if (clock < 0.92) return { name: 'Night', light: 0.12 };
  return { name: 'Dawn', light: 0.5 };
}

export function isNight(clock) {
  return clock >= 0.55 && clock < 0.92;
}

export function addItem(state, item, count) {
  state.inventory[item] = (state.inventory[item] || 0) + count;
}

export function hasCost(state, cost) {
  return Object.entries(cost).every(([item, n]) => (state.inventory[item] || 0) >= n);
}

export function canCraft(state, recipeKey) {
  const recipe = RECIPES[recipeKey];
  if (!recipe) return false;
  if (!hasCost(state, recipe.cost)) return false;
  if (recipe.needsFire && !state.built.campfire) return false;
  if (recipeKey === 'campfire' && state.built.campfire) return false;
  if (recipeKey === 'shelter' && state.built.shelter) return false;
  return true;
}

// Crafting spends the cost and places the result. Returns a message or null.
export function craftRecipe(state, recipeKey) {
  if (!canCraft(state, recipeKey)) return null;
  const recipe = RECIPES[recipeKey];
  for (const [item, n] of Object.entries(recipe.cost)) state.inventory[item] -= n;
  state.crafted++;
  const p = state.player;
  if (recipeKey === 'campfire') {
    state.built.campfire = { x: p.x + 70 * p.facing, y: p.y + 30, lit: true };
    return 'Campfire built — its light keeps wolves back.';
  }
  if (recipeKey === 'shelter') {
    state.built.shelter = { x: p.x - 90 * p.facing, y: p.y - 40 };
    return 'Shelter raised — sleep heals you at dawn.';
  }
  if (recipeKey === 'torch') {
    state.built.torchesLit++;
    addItem(state, 'torch', 1);
    return 'Torch lit — wolves keep their distance.';
  }
  addItem(state, 'meal', 1);
  return 'Meal cooked over the fire. Press R to eat it.';
}

export function eatItem(state, item) {
  const p = state.player;
  if (item === 'berry' && state.inventory.berry > 0) {
    state.inventory.berry--;
    p.hunger = clampNumber(p.hunger + 18, 0, MAX_VITAL);
    return 'Ate berries (+18 hunger).';
  }
  if (item === 'meal' && state.inventory.meal > 0) {
    state.inventory.meal--;
    p.hunger = clampNumber(p.hunger + 45, 0, MAX_VITAL);
    p.hp = clampNumber(p.hp + 10, 0, MAX_VITAL);
    return 'Ate a warm meal (+45 hunger, +10 health).';
  }
  return null;
}

export function damagePlayer(state, amount, cause) {
  const p = state.player;
  p.hp = clampNumber(p.hp - amount, 0, MAX_VITAL);
  p.hurtFlash = 0.45;
  addFloater(state, p.x, p.y - 42, `-${amount} ${cause}`, '#ff6b5e');
  if (p.hp <= 0) state.status = 'dead';
}

export function addFloater(state, x, y, text, color) {
  state.floaters.push({ x, y, text, color: color || '#ffe9a8', life: 1.4 });
}

export function addMessage(state, text) {
  state.messages.push(text);
  if (state.messages.length > 4) state.messages.shift();
}

export function advanceClock(state, dt) {
  state.clock += dt / DAY_LENGTH_SECONDS;
  state.elapsed += dt;
  if (state.clock >= 1) {
    state.clock -= 1;
    state.day++;
    state.nightSpawnedForDay = 0;
    state.wolvesWarned = false;
    if (state.day > NIGHTS_TO_WIN) {
      state.status = 'won';
      return;
    }
    // A new dawn: a shelter lets the survivor rest and recover.
    if (state.built.shelter) {
      state.player.hp = clampNumber(state.player.hp + 25, 0, MAX_VITAL);
      addMessage(state, 'You slept in your shelter (+25 health).');
    }
    state.nightsSurvived = state.day - 1;
  }
}

// Hunger falls steadily; an empty belly eats health instead.
export function drainVitals(state, dt, sprinting) {
  const p = state.player;
  p.hunger = clampNumber(p.hunger - dt * 0.55, 0, MAX_VITAL);
  if (sprinting) p.stamina = clampNumber(p.stamina - dt * 22, 0, MAX_VITAL);
  else p.stamina = clampNumber(p.stamina + dt * 11, 0, MAX_VITAL);
  if (p.hunger <= 0) p.hp = clampNumber(p.hp - dt * 1.6, 0, MAX_VITAL);
  if (p.hp <= 0) state.status = 'dead';
  if (p.hurtFlash > 0) p.hurtFlash -= dt;
  if (p.swingTimer > 0) p.swingTimer -= dt;
  if (p.swingCooldown > 0) p.swingCooldown -= dt;
  if (p.gatherCooldown > 0) p.gatherCooldown -= dt;
}
