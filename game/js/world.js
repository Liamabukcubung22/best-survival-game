// Emberwood — world generation: a seeded forest clearing with gatherable nodes,
// a pond, flowers and grass. Nodes are the things the player gathers.
import { mulberry32, randomInRange, randomInt, pickOne, distanceBetween } from './rng.js';

export const WORLD_WIDTH = 2600;
export const WORLD_HEIGHT = 1900;
export const GATHER_RADIUS = 86;

const TREE_SPOTS = 74;
const ROCK_SPOTS = 30;
const BUSH_SPOTS = 26;
const GRASS_SPOTS = 46;

export function generateWorld(seedText) {
  const rng = mulberry32(seedText);
  const nodes = [];
  const decor = [];
  let id = 0;

  function scatter(kind, count, minGap) {
    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 40) {
      guard++;
      const x = randomInRange(rng, 90, WORLD_WIDTH - 90);
      const y = randomInRange(rng, 90, WORLD_HEIGHT - 90);
      if (distanceBetween(x, y, WORLD_WIDTH / 2, WORLD_HEIGHT / 2) < 190) continue;
      if (nodes.some((n) => distanceBetween(x, y, n.x, n.y) < minGap)) continue;
      nodes.push(makeNode(kind, id++, x, y, rng));
      placed++;
    }
  }

  scatter('tree', TREE_SPOTS, 74);
  scatter('rock', ROCK_SPOTS, 96);
  scatter('bush', BUSH_SPOTS, 92);
  scatter('grass', GRASS_SPOTS, 60);

  for (let i = 0; i < 90; i++) {
    decor.push({
      kind: pickOne(rng, ['flower', 'flower', 'mushroom', 'pebble']),
      x: randomInRange(rng, 40, WORLD_WIDTH - 40),
      y: randomInRange(rng, 40, WORLD_HEIGHT - 40),
      hue: randomInt(rng, 0, 5),
      size: randomInRange(rng, 3, 7),
    });
  }

  return {
    seed: seedText,
    nodes,
    decor,
    pond: { x: WORLD_WIDTH * 0.78, y: WORLD_HEIGHT * 0.24, rx: 190, ry: 110 },
    clearing: { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 },
  };
}

function makeNode(kind, id, x, y, rng) {
  const base = { id, kind, x, y, amount: 0, maxAmount: 0, respawnIn: 0, wobble: rng() * Math.PI * 2 };
  if (kind === 'tree') return { ...base, amount: 3, maxAmount: 3, yieldItem: 'wood', yieldCount: 2, label: 'Pine tree' };
  if (kind === 'rock') return { ...base, amount: 3, maxAmount: 3, yieldItem: 'stone', yieldCount: 2, label: 'Grey rock' };
  if (kind === 'bush') return { ...base, amount: 3, maxAmount: 3, yieldItem: 'berry', yieldCount: 3, label: 'Berry bush' };
  return { ...base, amount: 2, maxAmount: 2, yieldItem: 'fiber', yieldCount: 2, label: 'Dry grass' };
}

// The closest node the player can gather from, or null when nothing is in reach.
export function nearestGatherableNode(world, x, y) {
  let best = null;
  let bestDist = GATHER_RADIUS;
  for (const node of world.nodes) {
    if (node.amount <= 0) continue;
    const d = distanceBetween(x, y, node.x, node.y);
    if (d < bestDist) {
      bestDist = d;
      best = node;
    }
  }
  return best;
}

// Harvest one hit from a node; returns the item gained, or null when depleted.
export function harvestNode(node) {
  if (node.amount <= 0) return null;
  node.amount -= 1;
  if (node.amount === 0) node.respawnIn = 45;
  return { item: node.yieldItem, count: node.yieldCount };
}

// Slowly regrow depleted nodes so the forest never runs dry.
export function updateNodeRegrowth(world, dt) {
  for (const node of world.nodes) {
    if (node.amount < node.maxAmount && node.respawnIn > 0) {
      node.respawnIn -= dt;
      if (node.respawnIn <= 0) node.amount = node.maxAmount;
    }
  }
}

// A node is blocked for walking when it is a solid tree or rock with stock left.
export function isSolidNode(node) {
  return (node.kind === 'tree' || node.kind === 'rock') && node.amount > 0;
}
