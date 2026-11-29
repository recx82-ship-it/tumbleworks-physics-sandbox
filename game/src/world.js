// Tumbleworks — the world: everything that exists in the sandbox.
// Owns the body/spring/pin lists, the undo stack, explosions and the
// spawn helpers the tools and scenes share.

import { GRAVITY, GROUND_Y, MOTOR, SAND_CAP, STAGE_W } from './config.js';
import { makeBox, makeCircle, stepWorld } from './physics.js';

export function createWorld() {
  return {
    bodies: [],
    springs: [],
    pins: [],
    particles: [],
    gravity: GRAVITY,
    gravityScale: 1,
    wind: 0,
    time: 0,
    motorRamp: MOTOR.ramp,
    motorGain: MOTOR.gain,
    undoStack: [],
    // How many parts the player has placed in the active challenge.
    partsUsed: 0,
    // A short-lived shockwave ring drawn after a bomb goes off.
    blasts: [],
  };
}

export function addBody(world, body) {
  world.bodies.push(body);
  return body;
}

export function addGround(world, x0, x1, topY, tag = 'ground') {
  const w = x1 - x0;
  const h = 120;
  const ground = makeBox(x0 + w / 2, topY + h / 2, w, h, {
    static: true,
    material: 'stone',
    color: '#6f7d5a',
    edge: '#4c573d',
    tag,
  });
  world.bodies.push(ground);
  return ground;
}

// The flat floor most scenes stand on.
export function addFlatGround(world) {
  return addGround(world, -80, STAGE_W + 80, GROUND_Y, 'ground');
}

export function removeBody(world, body) {
  body.dead = true;
  world.springs = world.springs.filter((s) => s.a !== body && s.b !== body);
  world.pins = world.pins.filter((p) => p.body !== body);
}

// Keep only the static scenery: clear every body the player (or a scene
// loader) spawned as a prop.
export function clearDynamic(world) {
  for (const b of world.bodies) {
    if (!b.static) b.dead = true;
  }
  world.springs = [];
  world.pins = [];
  world.particles = [];
  world.blasts = [];
}

// ---------------------------------------------------------------- undo

function snapshotOf(world) {
  return JSON.stringify({
    bodies: world.bodies.map((b) => ({
      id: b.id,
      shape: b.shape, x: b.x, y: b.y, vx: b.vx, vy: b.vy, angle: b.angle, av: b.av,
      w: b.w, h: b.h, r: b.r, static: b.static, material: b.material, density: b.density,
      friction: b.friction, rest: b.rest, color: b.color, edge: b.edge, tag: b.tag,
      isGold: b.isGold, motor: b.motor,
    })),
    springs: world.springs.map((s) => ({
      a: s.a.id, b: s.b.id, ax: s.ax, ay: s.ay, bx: s.bx, by: s.by,
      rest: s.rest, stiff: s.stiff, damp: s.damp, breakForce: s.breakForce,
    })),
    pins: world.pins.map((p) => ({
      body: p.body.id, lx: p.lx, ly: p.ly, x: p.x, y: p.y,
      stiff: p.stiff, breakForce: p.breakForce,
    })),
    partsUsed: world.partsUsed,
  });
}

export function pushUndo(world) {
  world.undoStack.push(snapshotOf(world));
  if (world.undoStack.length > 50) world.undoStack.shift();
}

export function undo(world) {
  const snap = world.undoStack.pop();
  if (!snap) return false;
  const data = JSON.parse(snap);
  const byId = new Map();
  world.bodies = data.bodies.map((d) => {
    const b = d.shape === 'circle'
      ? makeCircle(d.x, d.y, d.r, { static: d.static, material: d.material, density: d.density, friction: d.friction, rest: d.rest, color: d.color, edge: d.edge, tag: d.tag, isGold: d.isGold, motor: d.motor })
      : makeBox(d.x, d.y, d.w, d.h, { static: d.static, material: d.material, density: d.density, friction: d.friction, rest: d.rest, color: d.color, edge: d.edge, tag: d.tag, isGold: d.isGold, motor: d.motor, angle: d.angle });
    b.vx = d.vx;
    b.vy = d.vy;
    b.av = d.av;
    b.id = d.id;
    byId.set(d.id, b);
    return b;
  });
  // Springs and pins reference bodies by id; rebuild them against the
  // restored bodies (a snapshot that names a missing body drops the link).
  world.springs = [];
  for (const s of data.springs) {
    const a = byId.get(s.a);
    const b = byId.get(s.b);
    if (!a || !b) continue;
    world.springs.push({
      kind: 'spring', a, b, ax: s.ax, ay: s.ay, bx: s.bx, by: s.by,
      rest: s.rest, stiff: s.stiff, damp: s.damp, breakForce: s.breakForce,
      broken: false, color: '#e8e0c8',
    });
  }
  world.pins = [];
  for (const p of data.pins) {
    const body = byId.get(p.body);
    if (!body) continue;
    world.pins.push({
      kind: 'pin', body, lx: p.lx, ly: p.ly, x: p.x, y: p.y,
      stiff: p.stiff, breakForce: p.breakForce, broken: false,
    });
  }
  world.partsUsed = data.partsUsed;
  world.particles = [];
  world.blasts = [];
  return true;
}

// ---------------------------------------------------------------- stepping

export function step(world, dt) {
  stepWorld(world, dt);
  for (const blast of world.blasts) blast.life -= dt;
  world.blasts = world.blasts.filter((b) => b.life > 0);
}

// ---------------------------------------------------------------- explosion

export function detonate(world, x, y, radius = 170, power = 950) {
  world.blasts.push({ x, y, radius, life: 0.55, maxLife: 0.55 });
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const speed = 120 + Math.random() * 260;
    world.particles.push({
      x, y,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed - 60,
      life: 0.5 + Math.random() * 0.4,
      kind: 'spark',
    });
  }
  for (const b of world.bodies) {
    if (b.static || b.dead) continue;
    const dx = b.x - x;
    const dy = b.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist > radius) continue;
    const falloff = 1 - dist / radius;
    const nx = dist > 0.001 ? dx / dist : 0;
    const ny = dist > 0.001 ? dy / dist : -1;
    const kick = power * falloff;
    b.vx += nx * kick;
    b.vy += (ny - 0.45) * kick;
    b.av += (Math.random() - 0.5) * 14 * falloff;
  }
}

// ---------------------------------------------------------------- spawns

export function spawnBall(world, x, y, opts = {}) {
  return addBody(world, makeCircle(x, y, opts.r || 18, {
    material: opts.material || 'rubber',
    density: opts.density,
    isGold: opts.isGold || false,
    tag: opts.tag || 'ball',
  }));
}

export function spawnBox(world, x, y, w = 44, h = 44, opts = {}) {
  return addBody(world, makeBox(x, y, w, h, {
    material: opts.material || 'wood',
    angle: opts.angle || 0,
    tag: opts.tag || 'box',
  }));
}

export function spawnWheel(world, x, y, opts = {}) {
  return addBody(world, makeCircle(x, y, opts.r || 20, {
    material: 'rubber',
    motor: opts.motor !== undefined ? opts.motor : 6,
    tag: opts.tag || 'wheel',
  }));
}

export function spawnSand(world, x, y) {
  const grains = world.bodies.filter((b) => b.material === 'sand' && !b.dead).length;
  if (grains >= SAND_CAP) return null;
  return addBody(world, makeCircle(x + (Math.random() - 0.5) * 6, y + (Math.random() - 0.5) * 6, 3, {
    material: 'sand',
    tag: 'sand',
  }));
}

export function goldBall(world) {
  return world.bodies.find((b) => b.isGold && !b.dead);
}

// A body is "settled" when it is barely moving — used by the win checks.
export function isSettled(b) {
  return Math.hypot(b.vx, b.vy) < 12 && Math.abs(b.av) < 0.4;
}
