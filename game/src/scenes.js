// Preset scenes: one function per scene, each building a little world worth
// playing with. All spawn through the world's spawn helpers so counts stay right.
import { WORLD } from './config.js';
import { spawnBody, makeSpringInWorld } from './world.js';

function ball(world, x, y, r, material = 'rubber', isGold = false) {
  return spawnBody(world, { shape: 'circle', x, y, r, material, isGold });
}
function box(world, x, y, w, h, material = 'wood', angle = 0) {
  return spawnBody(world, { shape: 'box', x, y, w, h, material, angle });
}
function plank(world, x, y, len, angle = 0) {
  return spawnBody(world, { shape: 'box', x, y, w: len, h: 16, material: 'wood', angle });
}
function wheel(world, x, y, r = 26) {
  return spawnBody(world, { shape: 'circle', x, y, r, material: 'rubber', motor: 0 });
}

export function buildScene(world, id) {
  const rng = world.rng;
  const groundY = WORLD.groundY;
  if (id === 'tower') {
    const cx = 800;
    for (let row = 0; row < 9; row++) {
      const y = groundY - 22 - row * 44;
      const w = row % 2 === 0 ? 150 : 110;
      box(world, cx + rng.range(-4, 4), y, w, 40, row % 3 === 0 ? 'stone' : 'wood');
      if (row % 2 === 1) ball(world, cx + rng.range(-120, 120), y - 60, 16, 'rubber');
    }
    ball(world, 420, groundY - 120, 34, 'rubber');
    ball(world, 1180, groundY - 90, 26, 'metal');
    plank(world, 620, groundY - 130, 170, 0.35);
  } else if (id === 'domino') {
    let x = 260;
    for (let i = 0; i < 16; i++) {
      box(world, x, groundY - 45, 18, 90, i % 2 ? 'wood' : 'metal', 0);
      x += 62;
      if (i === 7) { // a little gap bridged by a plank ramp
        plank(world, x - 10, groundY - 60, 120, -0.18);
        x += 90;
      }
    }
    // A spring-linked pair at the end, and a ball ready to roll in.
    const a = box(world, x + 40, groundY - 30, 60, 60, 'stone');
    const b = box(world, x + 150, groundY - 30, 60, 60, 'stone');
    if (a && b) makeSpringInWorld(world, a, b, 0, 0, 0, 0);
    ball(world, 130, groundY - 60, 26, 'rubber');
    ball(world, 1450, 300, 30, 'gold');
  } else if (id === 'bridge') {
    // Two cliffs with a gap; four planks laid across it, end to end exactly
    // from cliff edge to cliff edge, their tops flush with the cliff tops so
    // a ball rolls straight across. Hinges and cliff pins are two springs
    // each, so the chain holds its shape instead of sagging like a rope.
    const cliffL = spawnBody(world, { shape: 'box', x: 300, y: groundY - 40, w: 600, h: 160, static: true, material: 'stone' });
    cliffL.color = '#6b7a63'; cliffL.edge = '#4c5847';
    const cliffR = spawnBody(world, { shape: 'box', x: 1300, y: groundY - 40, w: 600, h: 160, static: true, material: 'stone' });
    cliffR.color = '#6b7a63'; cliffR.edge = '#4c5847';
    const planks = [];
    for (let i = 0; i < 4; i++) {
      const p = plank(world, 650 + i * 100, groundY - 112, 100, 0);
      if (p) planks.push(p);
    }
    for (let i = 1; i < planks.length; i++) {
      makeSpringInWorld(world, planks[i - 1], planks[i], 50, -6, -50, -6, { stiff: 2500, breakForce: 200000 });
      makeSpringInWorld(world, planks[i - 1], planks[i], 50, 6, -50, 6, { stiff: 2500, breakForce: 200000 });
    }
    // Pin the ends to the cliff corners with two springs each.
    if (planks[0]) {
      makeSpringInWorld(world, cliffL, planks[0], 300, -80, -50, -6, { stiff: 2000, breakForce: 300000 });
      makeSpringInWorld(world, cliffL, planks[0], 300, -80, -50, 6, { stiff: 2000, breakForce: 300000 });
    }
    if (planks[3]) {
      makeSpringInWorld(world, cliffR, planks[3], -300, -80, 50, -6, { stiff: 2000, breakForce: 300000 });
      makeSpringInWorld(world, cliffR, planks[3], -300, -80, 50, 6, { stiff: 2000, breakForce: 300000 });
    }
    ball(world, 180, groundY - 190, 24, 'gold', true);
    ball(world, 1450, groundY - 190, 22, 'rubber');
  } else if (id === 'car') {
    // A little rover on flat ground, driving right toward a kicker ramp that
    // launches it into the air: two motor wheels under a plank chassis, a
    // crate strapped on top, all held with two-spring mounts.
    const kicker = spawnBody(world, { shape: 'box', x: 780, y: groundY - 35, w: 280, h: 24, static: true, material: 'wood', angle: -0.22 });
    kicker.color = '#a8763e'; kicker.edge = '#7d5426';
    const chassis = plank(world, 350, 715, 190, 0);
    const w1 = wheel(world, 295, 770, 30);
    const w2 = wheel(world, 410, 770, 30);
    if (w1) w1.motor = 9;
    if (w2) w2.motor = 9;
    if (chassis && w1) {
      makeSpringInWorld(world, chassis, w1, -57, -7, 0, 0, { stiff: 2500, breakForce: 200000 });
      makeSpringInWorld(world, chassis, w1, -57, 7, 0, 0, { stiff: 2500, breakForce: 200000 });
    }
    if (chassis && w2) {
      makeSpringInWorld(world, chassis, w2, 57, -7, 0, 0, { stiff: 2500, breakForce: 200000 });
      makeSpringInWorld(world, chassis, w2, 57, 7, 0, 0, { stiff: 2500, breakForce: 200000 });
    }
    const crate = box(world, 350, 682, 56, 44, 'wood');
    if (chassis && crate) {
      makeSpringInWorld(world, chassis, crate, -24, -8, -24, 22, { stiff: 2500, breakForce: 300000 });
      makeSpringInWorld(world, chassis, crate, 24, -8, 24, 22, { stiff: 2500, breakForce: 300000 });
    }
    ball(world, 1250, 200, 28, 'rubber');
    ball(world, 1400, 300, 20, 'rubber');
  } else if (id === 'pyramid') {
    const cx = 800;
    const rows = 7;
    for (let row = 0; row < rows; row++) {
      const count = rows - row;
      for (let i = 0; i < count; i++) {
        const x = cx + (i - (count - 1) / 2) * 66;
        const y = groundY - 31 - row * 62;
        box(world, x, y, 62, 58, (row + i) % 3 === 0 ? 'stone' : (row + i) % 3 === 1 ? 'wood' : 'metal');
      }
    }
    ball(world, 800, groundY - 520, 30, 'gold');
    ball(world, 300, 200, 26, 'rubber');
  } else if (id === 'chain') {
    // A chain of planks pinned at the top, swinging over a pile of balls.
    let prev = null;
    let prevX = 800, prevY = 120;
    const anchor = spawnBody(world, { shape: 'box', x: 800, y: 110, w: 30, h: 30, static: true, material: 'metal' });
    anchor.color = '#5d7086'; anchor.edge = '#46545f';
    for (let i = 0; i < 7; i++) {
      const p = plank(world, prevX, prevY + 70, 130, 0);
      if (!p) break;
      if (i === 0) makeSpringInWorld(world, anchor, p, 0, 0, -58, 0, { stiff: 1200, breakForce: 200000 });
      else if (prev) makeSpringInWorld(world, prev, p, 58, 0, -58, 0, { stiff: 900, breakForce: 90000 });
      prev = p; prevX = p.x; prevY = p.y;
    }
    const last = prev;
    if (last) {
      const wreck = ball(world, last.x, last.y + 110, 34, 'metal');
      if (wreck) makeSpringInWorld(world, last, wreck, 58, 0, 0, 0, { stiff: 900, breakForce: 90000 });
    }
    for (let i = 0; i < 8; i++) ball(world, 560 + i * 68, groundY - 40 - (i % 3) * 50, 24, i % 2 ? 'rubber' : 'wood');
  } else if (id === 'chaos') {
    for (let i = 0; i < 42; i++) {
      const x = rng.range(120, WORLD.width - 120);
      const y = rng.range(60, 420);
      if (i % 3 === 0) ball(world, x, y, rng.range(14, 34), rng.pick(['rubber', 'metal', 'wood', 'glass']));
      else if (i % 3 === 1) box(world, x, y, rng.range(34, 90), rng.range(34, 90), rng.pick(['wood', 'stone', 'metal']), rng.range(-0.5, 0.5));
      else plank(world, x, y, rng.range(90, 200), rng.range(-0.6, 0.6));
    }
    const w = wheel(world, 800, 200, 34);
    if (w) w.motor = 9;
  }
  // 'empty' builds nothing.
}
