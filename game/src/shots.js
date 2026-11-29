// Screenshot staging behind ?shot=<name>: each scene plays the real rules
// forward from a fresh world for a fixed number of steps, so the frame is what
// a short game really looks like — and the same seed always gives the same frame.
import { STEP, WORLD } from './config.js';
import { createWorld, step, explode, showMessage, spawnBody, makeSpringInWorld } from './world.js';
import { buildScene } from './scenes.js';
import { startChallenge } from './challenges.js';

const SHOTS = {
  // Cover: the block tower, mid-collapse, a bomb going off at its base.
  tower: { scene: 'tower', seconds: 0.7, after: (w) => { explode(w, 800, WORLD.groundY - 60, 1.1); } },
  // A plank bridge with the golden ball rolling across the gap.
  bridge: {
    scene: 'bridge', seconds: 2.6,
    kick: (w) => { const g = w.bodies.find((b) => b.isGold); if (g) { g.vx = 420; g.vy = -40; } },
  },
  // The rover, wheels spinning, caught mid-air off the kicker ramp.
  car: { scene: 'car', seconds: 3.0, after: null },
  // The domino run mid-topple: the rubber ball bowls the first domino over.
  domino: {
    scene: 'domino', seconds: 2.0,
    kick: (w) => { const b = w.bodies.find((x) => x.shape === 'circle' && x.x < 200); if (b) b.vx = 430; },
  },
  // Challenge mode: Bridge the Gap, planks already laid, ball on its way.
  challenge: {
    challenge: 'bridge', seconds: 2.6,
    kick: (w) => { const g = w.bodies.find((b) => b.isGold); if (g) { g.vx = 300; g.vy = -30; } },
  },
};

/**
 * Build the named shot in a fresh world and step it forward. Returns the world
 * to draw, already settled at its most photogenic moment.
 */
export function stageShot(name) {
  const def = SHOTS[name] ?? SHOTS.tower;
  const world = createWorld(20261129);
  if (def.challenge) {
    startChallenge(world, def.challenge);
    // The player has already laid four planks across the gap, end to end
    // exactly from cliff edge to cliff edge, tops flush with the cliff tops,
    // hinged and pinned to the cliffs like the bridge scene.
    const cliffs = world.bodies.filter((b) => b.static && b.w === 600).sort((a, b) => a.x - b.x);
    let prev = null;
    const staged = [];
    for (let i = 0; i < 4; i++) {
      const p = spawnBody(world, { shape: 'box', x: 650 + i * 100, y: WORLD.groundY - 112, w: 100, h: 16, material: 'wood', angle: 0 });
      if (p) staged.push(p);
      if (p && prev) {
        makeSpringInWorld(world, prev, p, 50, -6, -50, -6, { stiff: 2500, breakForce: 200000 });
        makeSpringInWorld(world, prev, p, 50, 6, -50, 6, { stiff: 2500, breakForce: 200000 });
      }
      prev = p;
    }
    if (cliffs[0] && staged[0]) {
      makeSpringInWorld(world, cliffs[0], staged[0], 300, -80, -50, -6, { stiff: 2000, breakForce: 300000 });
      makeSpringInWorld(world, cliffs[0], staged[0], 300, -80, -50, 6, { stiff: 2000, breakForce: 300000 });
    }
    if (cliffs[1] && staged[3]) {
      makeSpringInWorld(world, cliffs[1], staged[3], -300, -80, 50, -6, { stiff: 2000, breakForce: 300000 });
      makeSpringInWorld(world, cliffs[1], staged[3], -300, -80, 50, 6, { stiff: 2000, breakForce: 300000 });
    }
  } else {
    buildScene(world, def.scene);
  }
  const steps = Math.round(def.seconds / STEP);
  if (def.kick) def.kick(world);
  for (let i = 0; i < steps; i++) step(world, STEP);
  if (def.after) {
    def.after(world);
    for (let i = 0; i < Math.round(0.35 / STEP); i++) step(world, STEP);
  }
  if (name === 'tower') showMessage(world, 'Tumbleworks — build it, break it, bounce it!', 999);
  if (name === 'challenge') showMessage(world, 'Bridge the Gap — 4 planks laid, the golden ball is rolling!', 999);
  return world;
}
