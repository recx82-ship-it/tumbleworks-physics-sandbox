// Tumbleworks — the physics engine.
// Circle and box rigid bodies, SAT collision, impulse resolution with
// friction, positional spring constraints, pins and motor wheels.
// Written from scratch for this game; no physics library is used.

import { GRAVITY, MATERIALS } from './config.js';

let nextId = 1;

// ---------------------------------------------------------------- bodies

function finishBody(body, opts) {
  const mat = MATERIALS[opts.material || 'wood'];
  body.id = nextId++;
  body.material = opts.material || 'wood';
  body.density = opts.density !== undefined ? opts.density : mat.density;
  body.friction = opts.friction !== undefined ? opts.friction : mat.friction;
  body.rest = opts.rest !== undefined ? opts.rest : mat.bounce;
  body.color = opts.color || mat.color;
  body.edge = opts.edge || mat.edge;
  body.static = !!opts.static;
  body.tag = opts.tag || '';
  body.isGold = !!opts.isGold;
  body.motor = opts.motor !== undefined ? opts.motor : null;
  body.dead = false;
  if (body.shape === 'circle') {
    body.mass = body.static ? Infinity : body.density * Math.PI * body.r * body.r * 0.001;
    body.inertia = body.static ? Infinity : 0.5 * body.mass * body.r * body.r;
  } else {
    body.mass = body.static ? Infinity : body.density * body.w * body.h * 0.001;
    body.inertia = body.static ? Infinity : (body.mass * (body.w * body.w + body.h * body.h)) / 12;
  }
  body.invMass = body.static || !isFinite(body.mass) ? 0 : 1 / body.mass;
  body.invInertia = body.static || !isFinite(body.inertia) ? 0 : 1 / body.inertia;
  return body;
}

export function makeCircle(x, y, r, opts = {}) {
  return finishBody(
    { shape: 'circle', x, y, vx: 0, vy: 0, angle: 0, av: 0, r, w: r * 2, h: r * 2 },
    opts,
  );
}

export function makeBox(x, y, w, h, opts = {}) {
  return finishBody(
    { shape: 'box', x, y, vx: 0, vy: 0, angle: opts.angle || 0, av: 0, w, h, r: Math.hypot(w, h) / 2 },
    opts,
  );
}

// A distance constraint between two anchor points on two bodies.
// Solved positionally: it pulls the anchors toward their rest length
// instead of pushing with forces, which keeps long chains stable.
export function makeSpring(a, b, ax, ay, bx, by, opts = {}) {
  const pA = localToWorld(a, ax, ay);
  const pB = localToWorld(b, bx, by);
  return {
    kind: 'spring',
    a, b, ax, ay, bx, by,
    rest: opts.rest !== undefined ? opts.rest : Math.hypot(pB.x - pA.x, pB.y - pA.y),
    stiff: opts.stiff || 800,
    damp: opts.damp !== undefined ? opts.damp : 0.25,
    breakForce: opts.breakForce !== undefined ? opts.breakForce : 60000,
    broken: false,
    color: opts.color || '#e8e0c8',
  };
}

// A pin holds one anchor point of a body to a fixed point in the world.
export function makePin(body, lx, ly, x, y, opts = {}) {
  return {
    kind: 'pin',
    body, lx, ly, x, y,
    stiff: opts.stiff || 2000,
    breakForce: opts.breakForce !== undefined ? opts.breakForce : 300000,
    broken: false,
  };
}

// ---------------------------------------------------------------- helpers

export function localToWorld(body, lx, ly) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

export function worldToLocal(body, wx, wy) {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = wx - body.x;
  const dy = wy - body.y;
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

function boxCorners(b) {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  const hw = b.w / 2;
  const hh = b.h / 2;
  const pts = [
    [-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh],
  ];
  return pts.map(([lx, ly]) => ({ x: b.x + lx * c - ly * s, y: b.y + lx * s + ly * c }));
}

function boxAxes(b) {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  return [
    { x: c, y: s },
    { x: -s, y: c },
  ];
}

function projectBox(b, axis) {
  const corners = boxCorners(b);
  let min = Infinity;
  let max = -Infinity;
  for (const p of corners) {
    const d = p.x * axis.x + p.y * axis.y;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function pointInBox(px, py, b) {
  const local = worldToLocal(b, px, py);
  return Math.abs(local.x) <= b.w / 2 && Math.abs(local.y) <= b.h / 2;
}

// Velocity of a point on a body (linear + rotational).
function pointVelocity(b, px, py) {
  const rx = px - b.x;
  const ry = py - b.y;
  return { x: b.vx - b.av * ry, y: b.vy + b.av * rx };
}

// ---------------------------------------------------------------- collision

// Each contact: point, normal (from A to B), penetration depth.
function circleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = a.r + b.r;
  if (dist >= min) return null;
  const n = dist > 0.0001 ? { x: dx / dist, y: dy / dist } : { x: 1, y: 0 };
  return {
    px: a.x + n.x * a.r,
    py: a.y + n.y * a.r,
    nx: n.x, ny: n.y,
    depth: min - dist,
  };
}

function circleBox(circle, box) {
  const local = worldToLocal(box, circle.x, circle.y);
  const cx = Math.max(-box.w / 2, Math.min(box.w / 2, local.x));
  const cy = Math.max(-box.h / 2, Math.min(box.h / 2, local.y));
  const closest = localToWorld(box, cx, cy);
  let dx = circle.x - closest.x;
  let dy = circle.y - closest.y;
  let dist = Math.hypot(dx, dy);
  if (dist > circle.r) return null;
  let nx;
  let ny;
  let depth;
  if (dist > 0.0001) {
    nx = dx / dist;
    ny = dy / dist;
    depth = circle.r - dist;
  } else {
    // Centre inside the box: push out along the shallowest axis.
    const pushX = box.w / 2 - Math.abs(local.x);
    const pushY = box.h / 2 - Math.abs(local.y);
    const c = Math.cos(box.angle);
    const s = Math.sin(box.angle);
    if (pushX < pushY) {
      const sign = local.x >= 0 ? 1 : -1;
      nx = c * sign;
      ny = s * sign;
      depth = pushX + circle.r;
    } else {
      const sign = local.y >= 0 ? 1 : -1;
      nx = -s * sign;
      ny = c * sign;
      depth = pushY + circle.r;
    }
  }
  return { px: closest.x, py: closest.y, nx, ny, depth };
}

function boxBox(a, b) {
  const axes = [...boxAxes(a), ...boxAxes(b)];
  let bestDepth = Infinity;
  let bestAxis = null;
  for (const axis of axes) {
    const pa = projectBox(a, axis);
    const pb = projectBox(b, axis);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return null;
    if (overlap < bestDepth) {
      bestDepth = overlap;
      bestAxis = axis;
    }
  }
  // Normal must point from A toward B.
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx * bestAxis.x + dy * bestAxis.y < 0) {
    bestAxis = { x: -bestAxis.x, y: -bestAxis.y };
  }
  // Contact point: average of the corners of each box that lie inside the
  // other; fall back to the midpoint between the centres when the overlap
  // is edge-to-edge and no corner is inside.
  const points = [];
  for (const p of boxCorners(a)) if (pointInBox(p.x, p.y, b)) points.push(p);
  for (const p of boxCorners(b)) if (pointInBox(p.x, p.y, a)) points.push(p);
  let px;
  let py;
  if (points.length > 0) {
    px = points.reduce((s, p) => s + p.x, 0) / points.length;
    py = points.reduce((s, p) => s + p.y, 0) / points.length;
  } else {
    px = (a.x + b.x) / 2;
    py = (a.y + b.y) / 2;
  }
  return { px, py, nx: bestAxis.x, ny: bestAxis.y, depth: bestDepth };
}

function collidePair(a, b) {
  if (a.static && b.static) return null;
  if (a.shape === 'circle' && b.shape === 'circle') return circleCircle(a, b);
  if (a.shape === 'circle' && b.shape === 'box') {
    const hit = circleBox(a, b);
    if (!hit) return null;
    return { px: hit.px, py: hit.py, nx: -hit.nx, ny: -hit.ny, depth: hit.depth };
  }
  if (a.shape === 'box' && b.shape === 'circle') return circleBox(b, a);
  return boxBox(a, b);
}

// ---------------------------------------------------------------- impulse

function applyImpulse(a, b, contact) {
  const { px, py, nx, ny } = contact;
  const raX = px - a.x;
  const raY = py - a.y;
  const rbX = px - b.x;
  const rbY = py - b.y;
  const va = pointVelocity(a, px, py);
  const vb = pointVelocity(b, px, py);
  const rvx = vb.x - va.x;
  const rvy = vb.y - va.y;
  const vn = rvx * nx + rvy * ny;
  if (vn > 0) return; // separating already
  // Restitution only counts for a real impact: a resting contact that
  // keeps its bounce would jitter forever, micro-bouncing every step.
  const rest = vn < -30 ? Math.max(a.rest, b.rest) : 0;
  const raCross = raX * ny - raY * nx;
  const rbCross = rbX * ny - rbY * nx;
  const invMassSum =
    a.invMass + b.invMass +
    raCross * raCross * a.invInertia +
    rbCross * rbCross * b.invInertia;
  if (invMassSum <= 0) return;
  const jn = (-(1 + rest) * vn) / invMassSum;
  const ix = jn * nx;
  const iy = jn * ny;
  a.vx -= ix * a.invMass;
  a.vy -= iy * a.invMass;
  a.av -= a.invInertia * (raX * iy - raY * ix);
  b.vx += ix * b.invMass;
  b.vy += iy * b.invMass;
  b.av += b.invInertia * (rbX * iy - rbY * ix);

  // Friction: a tangent impulse, capped by the pair's grip.
  const tx = -ny;
  const ty = nx;
  const vt = rvx * tx + rvy * ty;
  const mu = (a.friction + b.friction) / 2;
  let jt = -vt / invMassSum;
  const maxFriction = jn * mu;
  if (jt > maxFriction) jt = maxFriction;
  if (jt < -maxFriction) jt = -maxFriction;
  const fx = jt * tx;
  const fy = jt * ty;
  a.vx -= fx * a.invMass;
  a.vy -= fy * a.invMass;
  a.av -= a.invInertia * (raX * fy - raY * fx);
  b.vx += fx * b.invMass;
  b.vy += fy * b.invMass;
  b.av += b.invInertia * (rbX * fy - rbY * fx);
}

function positionalCorrection(a, b, contact) {
  const slop = 0.5;
  const percent = 0.8;
  const depth = Math.max(contact.depth - slop, 0);
  if (depth <= 0) return;
  const total = a.invMass + b.invMass;
  if (total <= 0) return;
  const push = (depth * percent) / total;
  a.x -= contact.nx * push * a.invMass;
  a.y -= contact.ny * push * a.invMass;
  b.x += contact.nx * push * b.invMass;
  b.y += contact.ny * push * b.invMass;
}

// ---------------------------------------------------------------- springs & pins

function solveSpring(s) {
  if (s.broken) return;
  const pA = localToWorld(s.a, s.ax, s.ay);
  const pB = localToWorld(s.b, s.bx, s.by);
  let dx = pB.x - pA.x;
  let dy = pB.y - pA.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.0001) return;
  const err = dist - s.rest;
  // A stretched link snaps when the pull on it passes its breaking load.
  if (Math.abs(err) * s.stiff > s.breakForce) {
    s.broken = true;
    return;
  }
  const nx = dx / dist;
  const ny = dy / dist;
  // Positional distance constraint, solved the XPBD way: the correction
  // is split between the two bodies by an effective mass that counts both
  // the linear mass and the lever arm at each anchor, so a link also
  // rotates a body back into place instead of only shoving its centre.
  // (A centre-only correction lets a body spin freely around its anchor
  // while the link yanks its centre — that feedback blows a bridge apart
  // the moment a ball hits a plank's corner.)
  const rAx = pA.x - s.a.x;
  const rAy = pA.y - s.a.y;
  const rBx = pB.x - s.b.x;
  const rBy = pB.y - s.b.y;
  const crossA = rAx * ny - rAy * nx;
  const crossB = rBx * ny - rBy * nx;
  const eff =
    s.a.invMass + s.b.invMass +
    crossA * crossA * s.a.invInertia +
    crossB * crossB * s.b.invInertia;
  if (eff <= 0) return;
  const lambda = (err * 0.5) / eff;
  s.a.x += nx * lambda * s.a.invMass;
  s.a.y += ny * lambda * s.a.invMass;
  s.a.angle += s.a.invInertia * (rAx * (ny * lambda) - rAy * (nx * lambda));
  s.b.x -= nx * lambda * s.b.invMass;
  s.b.y -= ny * lambda * s.b.invMass;
  s.b.angle -= s.b.invInertia * (rBx * (ny * lambda) - rBy * (nx * lambda));
  // Damp the relative velocity along the link so it settles instead of
  // ringing: remove a fraction of the approach speed as an impulse split
  // by inverse mass. (A plain velocity kick scaled by an arbitrary
  // constant overshoots and pumps energy into the link — it must stay a
  // fraction of the relative speed.)
  const va = pointVelocity(s.a, pA.x, pA.y);
  const vb = pointVelocity(s.b, pB.x, pB.y);
  const rel = (vb.x - va.x) * nx + (vb.y - va.y) * ny;
  const total = s.a.invMass + s.b.invMass;
  if (total <= 0) return;
  const j = (-rel * s.damp) / total;
  s.a.vx -= nx * j * s.a.invMass;
  s.a.vy -= ny * j * s.a.invMass;
  s.b.vx += nx * j * s.b.invMass;
  s.b.vy += ny * j * s.b.invMass;
}

function solvePin(p) {
  if (p.broken) return;
  const anchor = localToWorld(p.body, p.lx, p.ly);
  const dx = p.x - anchor.x;
  const dy = p.y - anchor.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 0.0001) return;
  if (dist * p.stiff > p.breakForce) {
    p.broken = true;
    return;
  }
  const nx = dx / dist;
  const ny = dy / dist;
  // A pin is a point constraint, solved the same XPBD way as a spring:
  // the correction is split between shifting the body and rotating it,
  // by the effective mass at the anchor's lever arm. Shoving the centre
  // alone lets the body spin around its anchor while the pin yanks the
  // centre — the spin feeds the yank and the whole thing explodes.
  const rx = anchor.x - p.body.x;
  const ry = anchor.y - p.body.y;
  const cross = rx * ny - ry * nx;
  const eff = p.body.invMass + cross * cross * p.body.invInertia;
  if (eff <= 0) return;
  // Pins are stiff: correct half the gap per pass, three passes a step.
  const lambda = (dist * 0.5) / eff;
  p.body.x += nx * lambda * p.body.invMass;
  p.body.y += ny * lambda * p.body.invMass;
  p.body.angle += p.body.invInertia * (rx * (ny * lambda) - ry * (nx * lambda));
  // Kill the anchor's velocity toward or away from the pin with a proper
  // point impulse, so spin is corrected as spin instead of being turned
  // into runaway linear speed.
  const v = pointVelocity(p.body, anchor.x, anchor.y);
  const along = v.x * nx + v.y * ny;
  const j = (-along * 0.5) / eff;
  p.body.vx += nx * j * p.body.invMass;
  p.body.vy += ny * j * p.body.invMass;
  p.body.av += p.body.invInertia * (rx * (ny * j) - ry * (nx * j));
}

// ---------------------------------------------------------------- motors

function updateMotor(body, dt, ramp, gain) {
  if (body.motor === null || body.motor === undefined) return;
  const target = body.motor;
  const change = Math.max(-ramp * dt, Math.min(ramp * dt, gain * (target - body.av)));
  body.av += change;
}

// ---------------------------------------------------------------- stepping

export function stepWorld(world, dt) {
  const bodies = world.bodies.filter((b) => !b.dead);
  const g = GRAVITY * world.gravityScale;
  for (const b of bodies) {
    if (b.static) continue;
    b.vy += g * dt;
    b.vx += world.wind * dt;
    // Gentle air drag keeps fast bodies from running away forever.
    b.vx *= 1 - 0.02 * dt;
    b.vy *= 1 - 0.005 * dt;
    if (b.material === 'sand') {
      b.vx *= 1 - 1.6 * dt;
      b.vy *= 1 - 0.4 * dt;
      b.av *= 1 - 2 * dt;
    }
    updateMotor(b, dt, world.motorRamp, world.motorGain);
  }
  for (const b of bodies) {
    if (b.static) continue;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.av * dt;
  }
  // Collisions: two impulse passes, then push overlapping bodies apart.
  const contacts = [];
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const hit = collidePair(bodies[i], bodies[j]);
      if (hit) contacts.push([bodies[i], bodies[j], hit]);
    }
  }
  for (let pass = 0; pass < 2; pass++) {
    for (const [a, b, hit] of contacts) applyImpulse(a, b, hit);
  }
  for (const [a, b, hit] of contacts) positionalCorrection(a, b, hit);
  // Constraints: three positional passes, springs then pins.
  // Positions before the passes, so the passes can hand their effect back
  // to the velocities afterwards: a positional correction that moves a
  // body must also cancel the velocity that put it there, or gravity's
  // pull accumulates step after step and a bridge slowly sinks through
  // its own constraints. (This is the standard PBD velocity update,
  // scoped to the constraint phase so the collision impulses keep their
  // own velocity changes.)
  const before = bodies.map((b) => ({ x: b.x, y: b.y, angle: b.angle }));
  for (let pass = 0; pass < 3; pass++) {
    for (const s of world.springs) solveSpring(s);
    for (const p of world.pins) solvePin(p);
  }
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (b.static) continue;
    const s = before[i];
    b.vx += (b.x - s.x) / dt;
    b.vy += (b.y - s.y) / dt;
    b.av += (b.angle - s.angle) / dt;
  }
  // Prune broken links and dead bodies.
  world.springs = world.springs.filter((s) => !s.broken);
  world.pins = world.pins.filter((p) => !p.broken);
  world.bodies = world.bodies.filter((b) => !b.dead);
  // Particles age out on their own.
  for (const pt of world.particles) {
    pt.life -= dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 300 * dt;
  }
  world.particles = world.particles.filter((pt) => pt.life > 0);
  world.time += dt;
}
