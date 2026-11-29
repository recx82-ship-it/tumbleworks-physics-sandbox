// Tumbleworks — the eight preset scenes.
// Each builder fills a fresh world with static scenery and props. Scenes
// are built from a seeded generator, so the same scene always looks the
// same and the screenshot stagings stay reproducible.

import { BRIDGE, CRATE, GROUND_Y, KICKER, STAGE_W } from './config.js';
import { makeRng } from './random.js';
import { addBody, addFlatGround, addGround, spawnBall, spawnBox, spawnWheel } from './world.js';
import { makeBox, makeCircle, makePin, makeSpring } from './physics.js';

// ---------------------------------------------------------------- bridge

// The four planks, their hinges and their cliff pins. The bridge scene and
// the "Bridge the Gap" challenge share this exact build.
export function buildBridgePlanks(world) {
  const plankY = GROUND_Y - BRIDGE.drop;
  const planks = BRIDGE.centersX.map((cx) =>
    addBody(world, makeBox(cx, plankY, BRIDGE.plankLen, BRIDGE.plankThick, {
      material: 'wood', tag: 'plank',
    })),
  );
  // Hinges: two short links at the top and bottom edge of each shared seam.
  for (let i = 0; i < planks.length - 1; i++) {
    const left = planks[i];
    const right = planks[i + 1];
    for (const oy of [-6, 6]) {
      world.springs.push(makeSpring(left, right, 50, oy, -50, oy, {
        stiff: BRIDGE.hingeStiff,
        breakForce: BRIDGE.hingeBreak,
      }));
    }
  }
  // Cliff pins: the outer ends are tied to the cliff tops so the bridge
  // hangs from the edges instead of sliding into the gap.
  const cliffTop = plankY - BRIDGE.plankThick / 2;
  world.pins.push(makePin(planks[0], -50, -6, 600, cliffTop, {
    stiff: BRIDGE.cliffStiff, breakForce: BRIDGE.cliffBreak,
  }));
  world.pins.push(makePin(planks[0], -50, 6, 600, cliffTop, {
    stiff: BRIDGE.cliffStiff, breakForce: BRIDGE.cliffBreak,
  }));
  world.pins.push(makePin(planks[planks.length - 1], 50, -6, 1000, cliffTop, {
    stiff: BRIDGE.cliffStiff, breakForce: BRIDGE.cliffBreak,
  }));
  world.pins.push(makePin(planks[planks.length - 1], 50, 6, 1000, cliffTop, {
    stiff: BRIDGE.cliffStiff, breakForce: BRIDGE.cliffBreak,
  }));
  return planks;
}

export function buildBridgeCliffs(world) {
  const plankY = GROUND_Y - BRIDGE.drop;
  const top = plankY - BRIDGE.plankThick / 2;
  // Left plateau: top flush with the plank tops, edge exactly at x=600.
  addBody(world, makeBox(300, (top + 720) / 2, 600, 720 - top, {
    static: true, material: 'stone', color: '#6f7d5a', edge: '#4c573d', tag: 'cliff',
  }));
  // Right plateau: edge exactly at x=1000.
  addBody(world, makeBox(1140, (top + 720) / 2, 280, 720 - top, {
    static: true, material: 'stone', color: '#6f7d5a', edge: '#4c573d', tag: 'cliff',
  }));
  // A shallow pit floor at the bottom of the gap, for anything that falls.
  addBody(world, makeBox(800, 710, 400, 20, {
    static: true, material: 'stone', color: '#5d6b4c', edge: '#424d33', tag: 'pit',
  }));
}

// ---------------------------------------------------------------- scenes

function buildTower(world, rng) {
  addFlatGround(world);
  const cx = 560;
  // Six crates stacked, each row turned a touch for a hand-built look.
  for (let i = 0; i < 6; i++) {
    const y = GROUND_Y - 20 - i * 40;
    addBody(world, makeBox(cx + (i % 2 === 0 ? 2 : -2), y, 64, 40, {
      material: i % 2 === 0 ? 'wood' : 'stone',
      tag: i === 0 ? 'tower-base' : 'tower',
    }));
  }
  // A capstone ball and a spare crate at the foot of the tower.
  spawnBall(world, cx, GROUND_Y - 260, { r: 22, material: 'metal', tag: 'capstone' });
  spawnBox(world, cx + 130, GROUND_Y - 22, 44, 44, { material: 'wood', tag: 'spare' });
  spawnBox(world, cx - 140, GROUND_Y - 22, 44, 44, { material: 'metal', tag: 'spare' });
  void rng;
}

function buildBridge(world, rng) {
  buildBridgeCliffs(world);
  buildBridgePlanks(world);
  // The gold ball waits on the left cliff, ready to roll across.
  spawnBall(world, 150, GROUND_Y - BRIDGE.drop - 40, {
    r: 18, material: 'gold', density: 1.0, isGold: true, tag: 'gold',
  });
  // A couple of spare crates on the right cliff.
  spawnBox(world, 1120, GROUND_Y - BRIDGE.drop - 22, 44, 44, { material: 'wood', tag: 'spare' });
  void rng;
}

function buildCar(world, rng) {
  addFlatGround(world);
  // The kicker: a tilted ramp the rover launches off. It is long enough
  // that its low end sinks into the ground, so the ramp surface emerges
  // from the floor with no lip for a wheel to stall against.
  addBody(world, makeBox(KICKER.cx, KICKER.cy, 320, 14, {
    static: true, angle: KICKER.angle, material: 'wood', tag: 'kicker',
  }));
  // A small landing pad further down the track.
  addBody(world, makeBox(1080, GROUND_Y - 8, 120, 16, {
    static: true, material: 'stone', color: '#7d8a6a', edge: '#55613f', tag: 'pad',
  }));
  // The rover: a wooden chassis on two motor wheels, carrying a crate.
  // It starts parked on the foot of the ramp so it is climbing from the
  // first frame and launches off the top end on camera. The chassis sits
  // just clear of the wheel tops — if it overlapped the wheels, the
  // contact solver and the axle links would fight each other every step
  // and tear the rover apart.
  const rampTop = (x) => (KICKER.cy - 7 / Math.cos(KICKER.angle)) + (KICKER.cx - x) * Math.tan(-KICKER.angle);
  const rampNormal = { x: Math.sin(-KICKER.angle), y: -Math.cos(-KICKER.angle) };
  const wheelY = (x) => rampTop(x) - 20 * Math.cos(KICKER.angle);
  const startX = 640;
  const wheelL = spawnWheel(world, startX - 30, wheelY(startX - 30), { motor: 9, tag: 'rover-wheel' });
  const wheelR = spawnWheel(world, startX + 30, wheelY(startX + 30), { motor: 9, tag: 'rover-wheel' });
  const chassis = addBody(world, makeBox(
    startX + 34 * rampNormal.x, (wheelY(startX - 30) + wheelY(startX + 30)) / 2 + 34 * rampNormal.y,
    96, 24, { material: 'wood', angle: KICKER.angle, tag: 'rover' },
  ));
  // Axles: short stiff links from the chassis corners to the wheel hubs.
  for (const [wheel, lx] of [[wheelL, -26], [wheelR, 26]]) {
    world.springs.push(makeSpring(chassis, wheel, lx, 10, 0, 0, {
      stiff: 2400, damp: 0.4, breakForce: 400000,
    }));
  }
  const cargo = addBody(world, makeBox(
    chassis.x + 34 * rampNormal.x, chassis.y + 34 * rampNormal.y,
    CRATE.w, CRATE.h, { material: 'wood', angle: KICKER.angle, tag: 'cargo' },
  ));
  // Rolling start: the rover is already driving up the ramp when the
  // scene loads, so it reaches the top end and launches on camera.
  const drive = 110;
  const along = { x: Math.cos(KICKER.angle), y: Math.sin(KICKER.angle) };
  for (const part of [chassis, wheelL, wheelR, cargo]) {
    part.vx = drive * along.x;
    part.vy = drive * along.y;
  }
  wheelL.av = 5.5;
  wheelR.av = 5.5;
  // Cargo straps: two short links tie the crate to the chassis so the
  // climb's rocking cannot walk it off the deck before the launch.
  for (const lx of [-20, 20]) {
    world.springs.push(makeSpring(chassis, cargo, lx, -12, lx, 22, {
      stiff: 1500, damp: 0.3, breakForce: 200000,
    }));
  }
  // A chequered finish pole at the far end of the track.
  addBody(world, makeBox(1180, GROUND_Y - 70, 8, 140, {
    static: true, material: 'metal', color: '#e8e8e8', edge: '#888888', tag: 'flagpole',
  }));
  void rng;
}

function buildDominoes(world, rng) {
  addFlatGround(world);
  // Fourteen dominoes in a gentle arc, each standing on the ground.
  for (let i = 0; i < 14; i++) {
    const x = 240 + i * 52;
    const y = GROUND_Y - 30 - Math.sin(i * 0.45) * 14;
    addBody(world, makeBox(x, y, 12, 60, {
      material: 'wood', angle: Math.sin(i * 0.45) * 0.12, tag: 'domino',
    }));
  }
  // A steel ball at the head of the line, ready to be rolled in.
  spawnBall(world, 120, GROUND_Y - 20, { r: 20, material: 'metal', tag: 'striker' });
  void rng;
}

function buildPyramid(world, rng) {
  addFlatGround(world);
  const cx = 640;
  const rows = [5, 4, 3, 2, 1];
  rows.forEach((count, row) => {
    const y = GROUND_Y - 20 - row * 40;
    for (let i = 0; i < count; i++) {
      const x = cx + (i - (count - 1) / 2) * 58;
      addBody(world, makeBox(x, y, 56, 40, {
        material: row % 2 === 0 ? 'stone' : 'wood',
        tag: 'pyramid',
      }));
    }
  });
  // A gold ball crowns the pyramid.
  spawnBall(world, cx, GROUND_Y - 20 - rows.length * 40 - 18, {
    r: 18, material: 'gold', density: 1.0, isGold: true, tag: 'crown',
  });
  void rng;
}

function buildBouncy(world, rng) {
  addFlatGround(world);
  // Walls on both sides so the balls stay in view while they bounce.
  addBody(world, makeBox(30, 360, 24, 720, {
    static: true, material: 'stone', tag: 'wall',
  }));
  addBody(world, makeBox(STAGE_W - 30, 360, 24, 720, {
    static: true, material: 'stone', tag: 'wall',
  }));
  const colors = ['#d84a4a', '#4a90d8', '#4ad87a', '#d8b84a', '#9a5fd8'];
  for (let i = 0; i < 9; i++) {
    const r = rng.range(14, 30);
    const x = rng.range(140, STAGE_W - 140);
    const y = rng.range(80, 320);
    const ball = spawnBall(world, x, y, { r, material: 'rubber', tag: 'bouncy' });
    ball.color = colors[i % colors.length];
    ball.edge = '#5a2a2a';
  }
}

function buildPendulum(world, rng) {
  addFlatGround(world);
  // A beam across the top of the stage to hang from.
  const beam = addBody(world, makeBox(640, 110, 560, 20, {
    static: true, material: 'metal', tag: 'beam',
  }));
  // The bob hangs from the beam on two spring links, swung out to one side
  // so it starts moving the moment the scene loads.
  const bob = spawnBall(world, 820, 300, { r: 26, material: 'metal', tag: 'bob' });
  world.springs.push(makeSpring(beam, bob, 120, 8, 0, -20, {
    stiff: 1500, damp: 0.05, breakForce: 500000,
  }));
  world.springs.push(makeSpring(beam, bob, 150, 8, 0, -20, {
    stiff: 1500, damp: 0.05, breakForce: 500000,
  }));
  // A stack of crates for the bob to smash into as it swings.
  for (let i = 0; i < 3; i++) {
    spawnBox(world, 460, GROUND_Y - 22 - i * 44, 44, 44, { material: 'wood', tag: 'target' });
  }
  void rng;
}

function buildSandPit(world, rng) {
  addFlatGround(world);
  // A walled pit in the middle of the floor.
  addBody(world, makeBox(430, GROUND_Y - 55, 24, 110, {
    static: true, material: 'stone', tag: 'pit-wall',
  }));
  addBody(world, makeBox(850, GROUND_Y - 55, 24, 110, {
    static: true, material: 'stone', tag: 'pit-wall',
  }));
  // A seeded pile of sand already resting in the pit.
  for (let i = 0; i < 130; i++) {
    const x = rng.range(460, 820);
    const y = GROUND_Y - rng.range(4, 90) * (1 - Math.abs(x - 640) / 400);
    spawnBall(world, x, Math.max(y, GROUND_Y - 100), { r: 3, material: 'sand', tag: 'sand' });
  }
  // A few crates half-buried in the pile to dig out.
  spawnBox(world, 560, GROUND_Y - 30, 44, 44, { material: 'wood', tag: 'buried' });
  spawnBox(world, 700, GROUND_Y - 30, 44, 44, { material: 'metal', tag: 'buried' });
}

// ---------------------------------------------------------------- registry

export const SCENES = [
  { id: 'tower', name: 'Block Tower', seed: 101, build: buildTower },
  { id: 'bridge', name: 'Plank Bridge', seed: 202, build: buildBridge },
  { id: 'car', name: 'Car Ramp', seed: 303, build: buildCar },
  { id: 'dominoes', name: 'Domino Run', seed: 404, build: buildDominoes },
  { id: 'pyramid', name: 'Pyramid', seed: 505, build: buildPyramid },
  { id: 'bouncy', name: 'Bouncy Balls', seed: 606, build: buildBouncy },
  { id: 'pendulum', name: 'Pendulum', seed: 707, build: buildPendulum },
  { id: 'sandpit', name: 'Sand Pit', seed: 808, build: buildSandPit },
];

export function loadScene(world, id) {
  const scene = SCENES.find((s) => s.id === id) || SCENES[0];
  world.bodies = [];
  world.springs = [];
  world.pins = [];
  world.particles = [];
  world.blasts = [];
  world.undoStack = [];
  world.partsUsed = 0;
  world.time = 0;
  scene.build(world, makeRng(scene.seed));
  return scene;
}
