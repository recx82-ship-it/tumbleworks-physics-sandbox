// Tumbleworks physics: small rigid-body engine for circles and oriented boxes.
// Fixed 1/60 s steps, sequential impulses, a few solver passes. No dependencies.
import { MATERIALS, WORLD } from './config.js';

let nextId = 1;

export function makeBody(opts) {
  const mat = MATERIALS[opts.material ?? 'wood'];
  const body = {
    id: nextId++,
    shape: opts.shape, // 'circle' | 'box'
    x: opts.x, y: opts.y,
    vx: 0, vy: 0,
    angle: opts.angle ?? 0, angVel: 0,
    static: !!opts.static,
    material: opts.material ?? 'wood',
    color: opts.color ?? mat.color,
    edge: mat.edge,
    restitution: opts.restitution ?? mat.restitution,
    friction: opts.friction ?? mat.friction,
    motor: opts.motor ?? 0, // target angular velocity for motor wheels
    isGold: !!opts.isGold,
    isSand: !!opts.isSand,
    r: opts.r ?? 0,
    w: opts.w ?? 0, h: opts.h ?? 0,
    mass: 1, invMass: 1, inertia: 1, invInertia: 1,
    born: 0,
  };
  if (body.shape === 'circle') {
    const area = Math.PI * body.r * body.r;
    body.mass = Math.max(0.2, area * 0.004 * mat.density);
    body.inertia = 0.5 * body.mass * body.r * body.r;
  } else {
    body.mass = Math.max(0.2, body.w * body.h * 0.004 * mat.density);
    body.inertia = (body.mass * (body.w * body.w + body.h * body.h)) / 12;
  }
  if (body.static) { body.invMass = 0; body.invInertia = 0; }
  else { body.invMass = 1 / body.mass; body.invInertia = 1 / body.inertia; }
  return body;
}

export function bodyCorners(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const hw = b.w / 2, hh = b.h / 2;
  const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  return pts.map(([px, py]) => ({ x: b.x + px * c - py * s, y: b.y + px * s + py * c }));
}

function circleCircle(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = a.r + b.r;
  if (dist >= min || dist === 0) return null;
  const nx = dx / dist, ny = dy / dist;
  return { nx, ny, depth: min - dist, px: a.x + nx * a.r, py: a.y + ny * a.r };
}

function circleBox(circle, box) {
  const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
  const dx = circle.x - box.x, dy = circle.y - box.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const qx = Math.max(-box.w / 2, Math.min(box.w / 2, lx));
  const qy = Math.max(-box.h / 2, Math.min(box.h / 2, ly));
  let nx, ny, depth, px, py;
  if (qx === lx && qy === ly) {
    // Circle centre inside the box: push out along the smallest exit.
    const ex = box.w / 2 - Math.abs(lx), ey = box.h / 2 - Math.abs(ly);
    if (ex < ey) { nx = lx > 0 ? 1 : -1; ny = 0; depth = ex + circle.r; }
    else { nx = 0; ny = ly > 0 ? 1 : -1; depth = ey + circle.r; }
    const cc = Math.cos(box.angle), ss = Math.sin(box.angle);
    const wx = nx * cc - ny * ss, wy = nx * ss + ny * cc;
    return { nx: wx, ny: wy, depth, px: circle.x, py: circle.y };
  }
  const ddx = lx - qx, ddy = ly - qy;
  const dist = Math.hypot(ddx, ddy);
  if (dist >= circle.r) return null;
  const cc = Math.cos(box.angle), ss = Math.sin(box.angle);
  nx = (ddx / dist) * cc - (ddy / dist) * ss;
  ny = (ddx / dist) * ss + (ddy / dist) * cc;
  px = box.x + (qx * cc - qy * ss);
  py = box.y + (qx * ss + qy * cc);
  return { nx, ny, depth: circle.r - dist, px, py };
}

function project(corners, ax, ay) {
  let min = Infinity, max = -Infinity;
  for (const p of corners) {
    const d = p.x * ax + p.y * ay;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return [min, max];
}

function boxBox(a, b) {
  const ca = bodyCorners(a), cb = bodyCorners(b);
  const axes = [];
  for (const ang of [a.angle, b.angle]) {
    axes.push([Math.cos(ang), Math.sin(ang)]);
    axes.push([-Math.sin(ang), Math.cos(ang)]);
  }
  let minOverlap = Infinity, bestAxis = null;
  for (const [ax, ay] of axes) {
    const [minA, maxA] = project(ca, ax, ay);
    const [minB, maxB] = project(cb, ax, ay);
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) return null;
    if (overlap < minOverlap) { minOverlap = overlap; bestAxis = [ax, ay]; }
  }
  let [nx, ny] = bestAxis;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) { nx = -nx; ny = -ny; }
  // Contact point: average of the deepest vertices of b inside a (fallback: midpoint).
  let px = 0, py = 0, count = 0;
  for (const p of cb) {
    const dx = p.x - a.x, dy = p.y - a.y;
    const c = Math.cos(-a.angle), s = Math.sin(-a.angle);
    const lx = dx * c - dy * s, ly = dx * s + dy * c;
    if (Math.abs(lx) <= a.w / 2 + 1 && Math.abs(ly) <= a.h / 2 + 1) { px += p.x; py += p.y; count++; }
  }
  if (count > 0) { px /= count; py /= count; }
  else { px = (a.x + b.x) / 2; py = (a.y + b.y) / 2; }
  return { nx, ny, depth: minOverlap, px, py };
}

function collide(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') return circleCircle(a, b);
  if (a.shape === 'circle' && b.shape === 'box') {
    const hit = circleBox(a, b);
    return hit ? { nx: -hit.nx, ny: -hit.ny, depth: hit.depth, px: hit.px, py: hit.py } : null;
  }
  if (a.shape === 'box' && b.shape === 'circle') return circleBox(b, a);
  return boxBox(a, b);
}

function applyImpulse(a, b, c) {
  const rax = c.px - a.x, ray = c.py - a.y;
  const rbx = c.px - b.x, rby = c.py - b.y;
  const vaX = a.vx - a.angVel * ray, vaY = a.vy + a.angVel * rax;
  const vbX = b.vx - b.angVel * rby, vbY = b.vy + b.angVel * rbx;
  let rvx = vbX - vaX, rvy = vbY - vaY;
  const vn = rvx * c.nx + rvy * c.ny;
  if (vn > 0) return;
  const e = Math.min(a.restitution, b.restitution);
  const rnA = rax * c.ny - ray * c.nx, rnB = rbx * c.ny - rby * c.nx;
  const massSum = a.invMass + b.invMass + rnA * rnA * a.invInertia + rnB * rnB * b.invInertia;
  if (massSum === 0) return;
  let j = (-(1 + e) * vn) / massSum;
  // Resting contacts get no bounce.
  if (vn > -60) j = -vn / massSum;
  const ix = j * c.nx, iy = j * c.ny;
  a.vx -= ix * a.invMass; a.vy -= iy * a.invMass;
  a.angVel -= (rax * iy - ray * ix) * a.invInertia;
  b.vx += ix * b.invMass; b.vy += iy * b.invMass;
  b.angVel += (rbx * iy - rby * ix) * b.invInertia;
  // Friction.
  rvx = (b.vx - b.angVel * rby) - (a.vx - a.angVel * ray);
  rvy = (b.vy + b.angVel * rbx) - (a.vy + a.angVel * rax);
  const tx = -c.ny, ty = c.nx;
  const vt = rvx * tx + rvy * ty;
  const mu = Math.sqrt(a.friction * b.friction);
  let jt = (-vt / massSum) * 0.8;
  const maxFriction = j * mu;
  jt = Math.max(-maxFriction, Math.min(maxFriction, jt));
  const fx = jt * tx, fy = jt * ty;
  a.vx -= fx * a.invMass; a.vy -= fy * a.invMass;
  a.angVel -= (rax * fy - ray * fx) * a.invInertia;
  b.vx += fx * b.invMass; b.vy += fy * b.invMass;
  b.angVel += (rbx * fy - rby * fx) * b.invInertia;
  return Math.abs(j);
}

function positionalCorrection(a, b, c) {
  const percent = 0.6, slop = 0.5;
  const totalInv = a.invMass + b.invMass;
  if (totalInv === 0) return;
  const mag = Math.max(c.depth - slop, 0) / totalInv * percent;
  a.x -= c.nx * mag * a.invMass; a.y -= c.ny * mag * a.invMass;
  b.x += c.nx * mag * b.invMass; b.y += c.ny * mag * b.invMass;
}

// A spring is solved as a positional distance constraint (a few passes a step):
// the attach points are pulled toward their rest distance, which stays stable
// at any stiffness, and the relative velocity along the axis is damped so the
// joint does not oscillate. `stiff` only sets how hard a stretch pulls for the
// snap check: a spring whose stretch exceeds breakForce / stiff snaps.
function solveSpring(s, dt, events) {
  const { ax, ay, bx, by } = springEndpoints(s);
  let dx = bx - ax, dy = by - ay;
  const dist = Math.hypot(dx, dy) || 0.001;
  dx /= dist; dy /= dist;
  const err = dist - s.rest;
  if (Math.abs(err) * s.stiff > s.breakForce && !s.pin && !events.brokenSprings.includes(s)) {
    events.brokenSprings.push(s);
    return;
  }
  const invA = s.a && !s.a.static ? s.a.invMass : 0;
  const invB = !s.pin && s.b && !s.b.static ? s.b.invMass : 0;
  const total = invA + invB;
  if (total === 0) return;
  // Pull the attach points toward the rest distance (50% of the error a pass).
  const corr = err * 0.5;
  if (s.a && invA) { s.a.x += dx * corr * (invA / total); s.a.y += dy * corr * (invA / total); }
  if (!s.pin && s.b && invB) { s.b.x -= dx * corr * (invB / total); s.b.y -= dy * corr * (invB / total); }
  // Damp the relative velocity along the spring's axis.
  const va = s.a ? { x: s.a.vx, y: s.a.vy } : { x: 0, y: 0 };
  const vb = s.pin ? { x: 0, y: 0 } : s.b ? { x: s.b.vx, y: s.b.vy } : { x: 0, y: 0 };
  const relV = (vb.x - va.x) * dx + (vb.y - va.y) * dy;
  const lambda = (relV * Math.min(0.5, (s.damp ?? 9) / 45)) / total;
  if (s.a && invA) { s.a.vx += dx * lambda * invA; s.a.vy += dy * lambda * invA; }
  if (!s.pin && s.b && invB) { s.b.vx -= dx * lambda * invB; s.b.vy -= dy * lambda * invB; }
}

// A spring between two bodies (or a body and a world anchor). `pin` holds a
// body point to a fixed world anchor instead of to a second body.
export function makeSpring(a, b, ax, ay, bx, by, opts = {}) {
  const worldA = a ? { x: a.x + ax, y: a.y + ay } : { x: ax, y: ay };
  const worldB = b ? { x: b.x + bx, y: b.y + by } : { x: bx, y: by };
  return {
    id: nextId++,
    a, b, ax, ay, bx, by,
    rest: opts.rest ?? Math.hypot(worldB.x - worldA.x, worldB.y - worldA.y),
    stiff: opts.stiff ?? 420,
    damp: opts.damp ?? 9,
    breakForce: opts.breakForce ?? 42000,
    pin: !!opts.pin, // a pin: body point held to a world anchor (b is null)
    anchorX: opts.anchorX ?? worldB.x,
    anchorY: opts.anchorY ?? worldB.y,
  };
}

export function springEndpoints(s) {
  const ax = s.a ? s.a.x + s.ax * Math.cos(s.a.angle) - s.ay * Math.sin(s.a.angle) : s.ax;
  const ay = s.a ? s.a.y + s.ax * Math.sin(s.a.angle) + s.ay * Math.cos(s.a.angle) : s.ay;
  let bx, by;
  if (s.pin) { bx = s.anchorX; by = s.anchorY; }
  else if (s.b) {
    bx = s.b.x + s.bx * Math.cos(s.b.angle) - s.by * Math.sin(s.b.angle);
    by = s.b.y + s.bx * Math.sin(s.b.angle) + s.by * Math.cos(s.b.angle);
  } else { bx = s.bx; by = s.by; }
  return { ax, ay, bx, by };
}

export function stepWorld(world, dt, events) {
  const bodies = world.bodies;
  const g = world.gravity * world.gravityScale;
  const wind = world.wind;
  for (const b of bodies) {
    if (b.static) continue;
    b.vy += g * dt;
    b.vx += wind * dt;
    if (b.motor) {
      // Drive the wheel toward its target spin, hard enough to beat contact
      // friction: a motor wheel that cannot hold its spin cannot drive a car.
      const diff = b.motor - b.angVel;
      b.angVel += Math.max(-140 * dt, Math.min(140 * dt, diff * 0.6));
    }
    b.vx *= 0.999; b.vy *= 0.999; b.angVel *= 0.995;
  }
  // Springs (three passes: stiff joints settle better).
  for (let pass = 0; pass < 3; pass++) {
    for (const s of world.springs) solveSpring(s, dt, events);
  }
  // Mouse grab joint: a stiff spring to the pointer.
  if (world.grab) {
    const { body, x, y } = world.grab;
    if (!body.static) {
      const k = 0.9;
      body.vx += (x - body.x) * k * 12 * dt;
      body.vy += (y - body.y) * k * 12 * dt;
      body.angVel *= 0.9;
    }
  }
  // Integrate.
  for (const b of bodies) {
    if (b.static) continue;
    b.x += b.vx * dt; b.y += b.vy * dt;
    b.angle += b.angVel * dt;
  }
  // Collisions, a few solver passes.
  const contacts = [];
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j];
      if (a.static && b.static) continue;
      // Cheap broadphase: bounding circles.
      const ra = a.shape === 'circle' ? a.r : Math.hypot(a.w, a.h) / 2;
      const rb = b.shape === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
      const dx = b.x - a.x, dy = b.y - a.y;
      if (dx * dx + dy * dy > (ra + rb) * (ra + rb)) continue;
      const c = collide(a, b);
      if (c) contacts.push([a, b, c]);
    }
  }
  for (let pass = 0; pass < 3; pass++) {
    for (const [a, b, c] of contacts) {
      const impact = applyImpulse(a, b, c);
      if (pass === 0 && impact && impact > 260) {
        events.impacts.push({ x: c.px, y: c.py, strength: Math.min(impact, 1200) });
      }
    }
  }
  for (const [a, b, c] of contacts) positionalCorrection(a, b, c);
  // World bounds: floor, walls, ceiling. Bodies that fall out the bottom are removed.
  for (const b of bodies) {
    if (b.static) continue;
    const r = b.shape === 'circle' ? b.r : Math.max(b.w, b.h) / 2;
    if (b.x < r) { b.x = r; if (b.vx < 0) b.vx = -b.vx * b.restitution; }
    if (b.x > WORLD.width - r) { b.x = WORLD.width - r; if (b.vx > 0) b.vx = -b.vx * b.restitution; }
    if (b.y < r) { b.y = r; if (b.vy < 0) b.vy = -b.vy * b.restitution; }
    if (b.y > WORLD.height + 220) events.fellOut.push(b);
  }
  // Cap speeds so nothing tunnels or explodes numerically.
  for (const b of bodies) {
    if (b.static) continue;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 2400) { b.vx *= 2400 / sp; b.vy *= 2400 / sp; }
    if (Math.abs(b.angVel) > 30) b.angVel = Math.sign(b.angVel) * 30;
  }
}
