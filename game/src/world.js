// The world: every body, spring and particle the game owns, plus spawning,
// explosions, undo snapshots and the challenge bookkeeping.
import { WORLD } from './config.js';
import { makeBody, makeSpring, stepWorld } from './physics.js';
import { createRandom } from './random.js';

export function createWorld(seed) {
  const world = {
    seed,
    rng: createRandom(seed),
    bodies: [],
    springs: [],
    particles: [],
    gravity: WORLD.gravity,
    gravityScale: 1,
    wind: 0,
    time: 0,
    paused: false,
    speed: 1,
    grab: null,
    stats: { spawned: 0, broken: 0, explosions: 0 },
    challenge: null, // { id, state, startedAt, partsUsed, bombsUsed, won, stars }
    message: null, // { text, until }
    shake: 0,
    undoStack: [],
  };
  addGround(world);
  return world;
}

export function addGround(world) {
  const ground = makeBody({ shape: 'box', x: WORLD.width / 2, y: WORLD.groundY + 50, w: WORLD.width + 400, h: 100, static: true, material: 'stone' });
  ground.color = '#5d6b57';
  ground.edge = '#46523f';
  world.bodies.push(ground);
  // Side walls, invisible-ish but solid (kept thin so the playfield reads open).
  world.bodies.push(makeBody({ shape: 'box', x: -20, y: WORLD.height / 2, w: 40, h: WORLD.height * 2, static: true, material: 'stone' }));
  world.bodies.push(makeBody({ shape: 'box', x: WORLD.width + 20, y: WORLD.height / 2, w: 40, h: WORLD.height * 2, static: true, material: 'stone' }));
}

export function snapshot(world) {
  world.undoStack.push(JSON.stringify({
    bodies: world.bodies.filter((b) => !b.static).map((b) => ({ ...b })),
    springs: world.springs.map((s) => ({
      a: s.a ? s.a.id : null, b: s.b ? s.b.id : null, ax: s.ax, ay: s.ay, bx: s.bx, by: s.by,
      rest: s.rest, stiff: s.stiff, damp: s.damp, breakForce: s.breakForce, pin: s.pin,
      anchorX: s.anchorX, anchorY: s.anchorY,
    })),
  }));
  if (world.undoStack.length > 24) world.undoStack.shift();
}

export function undo(world) {
  const raw = world.undoStack.pop();
  if (!raw) return false;
  const data = JSON.parse(raw);
  const byId = new Map();
  world.bodies = world.bodies.filter((b) => b.static);
  for (const saved of data.bodies) {
    const b = makeBody({ shape: saved.shape, x: saved.x, y: saved.y, angle: saved.angle, material: saved.material, r: saved.r, w: saved.w, h: saved.h, motor: saved.motor, isGold: saved.isGold, isSand: saved.isSand, static: saved.static });
    b.id = saved.id; b.vx = saved.vx; b.vy = saved.vy; b.angVel = saved.angVel;
    b.color = saved.color; b.edge = saved.edge;
    world.bodies.push(b);
    byId.set(b.id, b);
  }
  world.springs = [];
  for (const s of data.springs) {
    const a = s.a ? byId.get(s.a) : null;
    const b = s.b ? byId.get(s.b) : null;
    if (s.pin) world.springs.push(makeSpring(a, null, s.ax, s.ay, 0, 0, { pin: true, anchorX: s.anchorX, anchorY: s.anchorY, rest: s.rest, stiff: s.stiff, damp: s.damp, breakForce: s.breakForce }));
    else if (a && b) world.springs.push(makeSpring(a, b, s.ax, s.ay, s.bx, s.by, { rest: s.rest, stiff: s.stiff, damp: s.damp, breakForce: s.breakForce }));
  }
  return true;
}

export function clearDynamic(world) {
  snapshot(world);
  world.bodies = world.bodies.filter((b) => b.static);
  world.springs = [];
  world.particles = [];
  world.grab = null;
}

export function spawnBody(world, opts) {
  if (world.bodies.filter((b) => !b.static).length >= WORLD.maxBodies) return null;
  const body = makeBody(opts);
  body.born = world.time;
  world.bodies.push(body);
  world.stats.spawned++;
  if (world.challenge && !world.challenge.won) world.challenge.partsUsed++;
  return body;
}

export function spawnSand(world, x, y) {
  const grains = world.bodies.filter((b) => b.isSand).length;
  if (grains >= WORLD.maxSand) return;
  const body = spawnBody(world, { shape: 'circle', x: x + world.rng.range(-6, 6), y: y + world.rng.range(-6, 6), r: world.rng.range(3, 5.5), material: 'stone', isSand: true });
  if (body) { body.color = '#e8c97a'; body.edge = '#b89a4e'; body.restitution = 0.05; body.friction = 0.95; }
}

export function makeSpringInWorld(world, a, b, ax, ay, bx, by, opts = {}) {
  if (world.springs.length >= WORLD.maxSprings) return null;
  const s = makeSpring(a, b, ax, ay, bx, by, opts);
  world.springs.push(s);
  return s;
}

export function pinBody(world, body, x, y) {
  if (world.springs.length >= WORLD.maxSprings) return null;
  // Local offset of the clicked point on the body.
  const c = Math.cos(-body.angle), s = Math.sin(-body.angle);
  const dx = x - body.x, dy = y - body.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const spring = makeSpring(body, null, lx, ly, 0, 0, { pin: true, anchorX: x, anchorY: y, rest: 0, stiff: 2600, damp: 30 });
  world.springs.push(spring);
  return spring;
}

export function removeBody(world, body) {
  world.bodies = world.bodies.filter((b) => b !== body);
  world.springs = world.springs.filter((s) => s.a !== body && s.b !== body);
  if (world.grab && world.grab.body === body) world.grab = null;
}

export function removeSpring(world, spring) {
  world.springs = world.springs.filter((s) => s !== spring);
}

export function explode(world, x, y, power = 1) {
  const R = 260 * power;
  for (const b of world.bodies) {
    if (b.static) continue;
    const dx = b.x - x, dy = b.y - y;
    const d = Math.hypot(dx, dy);
    if (d < R) {
      const f = (1 - d / R) * 1500 * power;
      const nx = d === 0 ? 0 : dx / d, ny = d === 0 ? -1 : dy / d;
      b.vx += nx * f * b.invMass * 8;
      b.vy += (ny * f - 260 * power) * b.invMass * 8;
      b.angVel += (world.rng.next() - 0.5) * 14;
    }
  }
  // Nearby springs snap.
  for (const s of [...world.springs]) {
    const { ax, ay } = { ax: s.a ? s.a.x : s.ax, ay: s.a ? s.a.y : s.ay };
    if (Math.hypot(ax - x, ay - y) < R * 0.7) removeSpring(world, s);
  }
  world.stats.explosions++;
  world.shake = Math.min(26, 10 + 16 * power);
  spawnBurst(world, x, y, power);
}

export function spawnBurst(world, x, y, power) {
  for (let i = 0; i < 46 * power; i++) {
    const a = world.rng.range(0, Math.PI * 2);
    const sp = world.rng.range(60, 520 * power);
    world.particles.push({
      kind: i % 3 === 0 ? 'spark' : 'smoke',
      x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120,
      life: world.rng.range(0.35, 1.1), maxLife: 1.1,
      size: world.rng.range(2, 7),
      color: i % 3 === 0 ? '#ffb347' : '#8a8f98',
    });
  }
  world.particles.push({ kind: 'ring', x, y, vx: 0, vy: 0, life: 0.45, maxLife: 0.45, size: 12, color: '#ffd27a' });
}

export function spawnImpactDust(world, x, y, strength) {
  const n = Math.min(10, Math.floor(strength / 130));
  for (let i = 0; i < n; i++) {
    world.particles.push({
      kind: 'dust', x, y,
      vx: world.rng.range(-90, 90), vy: world.rng.range(-160, -20),
      life: world.rng.range(0.3, 0.7), maxLife: 0.7,
      size: world.rng.range(2, 5), color: '#cbb98f',
    });
  }
}

export function stepParticles(world, dt) {
  for (const p of world.particles) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.kind !== 'ring') { p.vy += 500 * dt; p.vx *= 0.98; }
    else p.size += 620 * dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  if (world.particles.length > 700) world.particles.splice(0, world.particles.length - 700);
}

export function step(world, dt) {
  const events = { impacts: [], fellOut: [], brokenSprings: [] };
  stepWorld(world, dt, events);
  for (const hit of events.impacts) spawnImpactDust(world, hit.x, hit.y, hit.strength);
  for (const s of events.brokenSprings) {
    removeSpring(world, s);
    world.stats.broken++;
  }
  for (const b of events.fellOut) removeBody(world, b);
  stepParticles(world, dt);
  world.time += dt;
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 34);
  return events;
}

export function bodyAt(world, x, y) {
  // Topmost dynamic body under the point (search from the end: newest on top).
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (b.static) continue;
    if (b.shape === 'circle') {
      if (Math.hypot(x - b.x, y - b.y) <= b.r + 4) return b;
    } else {
      const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
      const dx = x - b.x, dy = y - b.y;
      const lx = dx * c - dy * s, ly = dx * s + dy * c;
      if (Math.abs(lx) <= b.w / 2 + 4 && Math.abs(ly) <= b.h / 2 + 4) return b;
    }
  }
  return null;
}

export function springAt(world, x, y) {
  for (let i = world.springs.length - 1; i >= 0; i--) {
    const s = world.springs[i];
    const { ax, ay, bx, by } = springEndpointsOf(s);
    const mx = (ax + bx) / 2, my = (ay + by) / 2;
    if (Math.hypot(x - mx, y - my) < 16) return s;
  }
  return null;
}

import { springEndpoints as springEndpointsOf } from './physics.js';

export function showMessage(world, text, seconds = 3) {
  world.message = { text, until: world.time + seconds };
}

export function dynamicCount(world) {
  return world.bodies.filter((b) => !b.static).length;
}
