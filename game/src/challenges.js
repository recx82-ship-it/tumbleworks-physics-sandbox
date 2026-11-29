// Challenges: little goals inside the sandbox, each with a setup, a win check
// and a star rating. A challenge is won in the world step, never by a button.
import { WORLD, CHALLENGES } from './config.js';
import { spawnBody, showMessage, makeSpringInWorld } from './world.js';

function plank(world, x, y, len, angle = 0) {
  return spawnBody(world, { shape: 'box', x, y, w: len, h: 16, material: 'wood', angle });
}
function ball(world, x, y, r, material = 'rubber', isGold = false) {
  return spawnBody(world, { shape: 'circle', x, y, r, material, isGold });
}
function box(world, x, y, w, h, material = 'wood') {
  return spawnBody(world, { shape: 'box', x, y, w, h, material });
}

export function startChallenge(world, id) {
  const def = CHALLENGES.find((c) => c.id === id);
  if (!def) return null;
  // Fresh lot, then the challenge's own setup.
  world.bodies = world.bodies.filter((b) => b.static);
  world.springs = [];
  world.particles = [];
  world.grab = null;
  world.undoStack = [];
  const challenge = { id, def, startedAt: world.time, partsUsed: 0, bombsUsed: 0, won: false, stars: 0, done: false };
  const groundY = WORLD.groundY;
  if (id === 'bridge') {
    const cliffL = spawnBody(world, { shape: 'box', x: 300, y: groundY - 40, w: 600, h: 160, static: true, material: 'stone' });
    cliffL.color = '#6b7a63'; cliffL.edge = '#4c5847';
    const cliffR = spawnBody(world, { shape: 'box', x: 1300, y: groundY - 40, w: 600, h: 160, static: true, material: 'stone' });
    cliffR.color = '#6b7a63'; cliffR.edge = '#4c5847';
    // The golden ball waits on the left cliff; the green zone is painted on the right.
    ball(world, 200, groundY - 200, 26, 'gold', true);
    challenge.goal = { x: 1180, y: groundY - 260, w: 240, h: 200 };
  } else if (id === 'tower') {
    const platform = spawnBody(world, { shape: 'box', x: 800, y: groundY - 20, w: 420, h: 40, static: true, material: 'stone' });
    platform.color = '#6b7a63'; platform.edge = '#4c5847';
    for (let row = 0; row < 5; row++) {
      for (let i = 0; i < 2; i++) {
        box(world, 730 + i * 140, groundY - 62 - row * 62, 130, 58, row % 2 ? 'stone' : 'wood');
      }
    }
    challenge.goal = { x: 590, y: groundY - 60, w: 420, h: 40 }; // the platform itself
    challenge.target = 8; // blocks to knock off
  } else if (id === 'rover') {
    const ramp = spawnBody(world, { shape: 'box', x: 380, y: groundY - 70, w: 380, h: 26, static: true, material: 'wood', angle: -0.4 });
    ramp.color = '#a8763e'; ramp.edge = '#7d5426';
    // A starter chassis and two motor wheels are already on the lot; add more parts.
    const chassis = plank(world, 700, groundY - 170, 170, 0);
    const w1 = spawnBody(world, { shape: 'circle', x: 645, y: groundY - 110, r: 30, material: 'rubber', motor: 7 });
    const w2 = spawnBody(world, { shape: 'circle', x: 765, y: groundY - 110, r: 30, material: 'rubber', motor: 7 });
    if (chassis && w1) makeSpringInWorld(world, chassis, w1, -55, 0, 0, 0, { stiff: 900, breakForce: 90000 });
    if (chassis && w2) makeSpringInWorld(world, chassis, w2, 55, 0, 0, 0, { stiff: 900, breakForce: 90000 });
    challenge.goal = { x: 1380, y: groundY - 260, w: 160, h: 200 };
  }
  challenge.partsUsed = 0; // the setup's own parts do not count against the player
  world.challenge = challenge;
  showMessage(world, `${def.name} — ${def.blurb}`, 5);
  return challenge;
}

export function stopChallenge(world) {
  world.challenge = null;
}

function starsFor(challenge, timeTaken) {
  let stars = 1;
  if (challenge.partsUsed <= challenge.def.par) stars++;
  if (timeTaken <= challenge.def.timePar) stars++;
  return stars;
}

export function checkChallenge(world) {
  const c = world.challenge;
  if (!c || c.won) return;
  const elapsed = world.time - c.startedAt;
  if (c.id === 'bridge') {
    const gold = world.bodies.find((b) => b.isGold);
    if (gold && gold.x > c.goal.x && gold.x < c.goal.x + c.goal.w && gold.y > c.goal.y && gold.y < c.goal.y + c.goal.h) {
      winChallenge(world, c, elapsed);
    }
  } else if (c.id === 'rover') {
    // Any rover part reaching the flag zone counts.
    const arrived = world.bodies.some((b) => !b.static && b.x > c.goal.x && b.x < c.goal.x + c.goal.w && b.y > c.goal.y && b.y < c.goal.y + c.goal.h);
    if (arrived) winChallenge(world, c, elapsed);
  } else if (c.id === 'tower') {
    const platform = c.goal;
    let off = 0;
    for (const b of world.bodies) {
      if (b.static || b.isSand) continue;
      if (b.y < WORLD.groundY - 40 && (b.x < platform.x || b.x > platform.x + platform.w)) off++;
    }
    if (off >= c.target) winChallenge(world, c, elapsed);
  }
}

function winChallenge(world, c, elapsed) {
  c.won = true;
  c.stars = starsFor(c, elapsed);
  c.done = true;
  showMessage(world, `Challenge complete! ${'★'.repeat(c.stars)}${'☆'.repeat(3 - c.stars)} — ${Math.round(elapsed)}s, ${c.partsUsed} parts used.`, 6);
}

// The tower challenge counts bombs: only three are allowed.
export function challengeBombsLeft(world) {
  const c = world.challenge;
  if (!c || c.id !== 'tower') return Infinity;
  return Math.max(0, 3 - c.bombsUsed);
}
