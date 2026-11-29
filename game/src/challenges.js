// Tumbleworks — the three challenges.
// Each challenge is a goal layered over the sandbox: build something, break
// something, or launch something, and earn stars for doing it efficiently.

import { GROUND_Y, KICKER } from './config.js';
import { addBody, addGround, goldBall, isSettled, spawnBall, spawnWheel } from './world.js';
import { makeBox, makeSpring } from './physics.js';
import { buildBridgeCliffs } from './scenes.js';

// Stars from parts used against par: at par or under is three stars,
// a few over is two, anything more is one.
function starsFor(parts, par) {
  if (parts <= par) return 3;
  if (parts <= par + 3) return 2;
  return 1;
}

// A rover: a wooden chassis on two motor wheels, linked by axle springs.
// The chassis sits just clear of the wheel tops — if it overlapped the
// wheels, the contact solver and the axle links would fight each other
// every step and tear the rover apart.
export function buildRover(world, cx, motorSpeed) {
  const chassis = addBody(world, makeBox(cx, GROUND_Y - 54, 96, 24, {
    material: 'wood', tag: 'rover',
  }));
  const wheelL = spawnWheel(world, cx - 30, GROUND_Y - 20, { motor: motorSpeed, tag: 'rover-wheel' });
  const wheelR = spawnWheel(world, cx + 30, GROUND_Y - 20, { motor: motorSpeed, tag: 'rover-wheel' });
  for (const [wheel, lx] of [[wheelL, -26], [wheelR, 26]]) {
    world.springs.push(makeSpring(chassis, wheel, lx, 10, 0, 0, {
      stiff: 2400, damp: 0.4, breakForce: 400000,
    }));
  }
  return chassis;
}

function buildGap(world) {
  buildBridgeCliffs(world);
  // No planks: the player builds the bridge. The gold ball waits on the
  // left cliff and the goal zone glows on the right one.
  spawnBall(world, 150, GROUND_Y - 152, {
    r: 18, material: 'gold', density: 1.0, isGold: true, tag: 'gold',
  });
}

function buildTopple(world) {
  addGround(world, -80, 1360, GROUND_Y, 'ground');
  // A tall tower of crates and stone blocks.
  for (let row = 0; row < 7; row++) {
    const y = GROUND_Y - 20 - row * 40;
    addBody(world, makeBox(640 + (row % 2 === 0 ? 0 : 4), y, 62, 40, {
      material: row % 2 === 0 ? 'wood' : 'stone',
      tag: row === 0 ? 'tower-base' : 'tower',
    }));
  }
  spawnBall(world, 640, GROUND_Y - 300, { r: 20, material: 'metal', tag: 'capstone' });
}

function buildLaunch(world) {
  addGround(world, -80, 1360, GROUND_Y, 'ground');
  // The kicker ramp and a rover ready to roll.
  addBody(world, makeBox(KICKER.cx, KICKER.cy, 320, 14, {
    static: true, angle: KICKER.angle, material: 'wood', tag: 'kicker',
  }));
  buildRover(world, 560, 9);
  // A finish pole at the far end of the track.
  addBody(world, makeBox(1180, GROUND_Y - 70, 8, 140, {
    static: true, material: 'metal', color: '#e8e8e8', edge: '#888888', tag: 'flagpole',
  }));
}

export const CHALLENGES = [
  {
    id: 'bridge-gap',
    name: 'Bridge the Gap',
    blurb: 'Span the gap with planks and roll the gold ball to the goal.',
    par: 6,
    goal: { x: 1000, y: GROUND_Y - 118, w: 280, h: 118 },
    build: buildGap,
    check(world) {
      const ball = goldBall(world);
      if (!ball) return { done: false, stars: 0, text: 'The gold ball is gone!' };
      const inGoal = ball.x > 1000 && ball.x < 1280 && ball.y > GROUND_Y - 160 && ball.y < GROUND_Y;
      if (inGoal && isSettled(ball)) {
        return {
          done: true,
          stars: starsFor(world.partsUsed, 6),
          text: `Goal! Parts used: ${world.partsUsed} (par 6)`,
        };
      }
      return { done: false, stars: 0, text: `Get the gold ball to the goal. Parts used: ${world.partsUsed} (par 6)` };
    },
  },
  {
    id: 'topple-tower',
    name: 'Topple the Tower',
    blurb: 'Knock the tower flat with bombs and balls. Fewer parts, more stars.',
    par: 4,
    goal: null,
    build: buildTopple,
    check(world) {
      const tower = world.bodies.filter((b) => b.tag === 'tower' || b.tag === 'tower-base' || b.tag === 'capstone');
      if (tower.length === 0) return { done: false, stars: 0, text: 'The tower is gone!' };
      const flat = tower.filter((b) => b.y > GROUND_Y - 70 || Math.abs(((b.angle % Math.PI) + Math.PI) % Math.PI) > 0.6);
      if (flat.length >= tower.length - 1 && world.time > 2) {
        return {
          done: true,
          stars: starsFor(world.partsUsed, 4),
          text: `Tower down! Parts used: ${world.partsUsed} (par 4)`,
        };
      }
      return { done: false, stars: 0, text: `Topple the tower. Parts used: ${world.partsUsed} (par 4)` };
    },
  },
  {
    id: 'launch-rover',
    name: 'Launch the Rover',
    blurb: 'Get the rover over the kicker and past the flag.',
    par: 3,
    goal: { x: 1080, y: GROUND_Y - 200, w: 200, h: 200 },
    build: buildLaunch,
    check(world) {
      const rover = world.bodies.find((b) => b.tag === 'rover');
      if (!rover) return { done: false, stars: 0, text: 'The rover is gone!' };
      if (rover.x > 1080) {
        return {
          done: true,
          stars: starsFor(world.partsUsed, 3),
          text: `Launched! Parts used: ${world.partsUsed} (par 3)`,
        };
      }
      return { done: false, stars: 0, text: `Drive the rover past the flag. Parts used: ${world.partsUsed} (par 3)` };
    },
  },
];

export function loadChallenge(world, id) {
  const challenge = CHALLENGES.find((c) => c.id === id) || CHALLENGES[0];
  world.bodies = [];
  world.springs = [];
  world.pins = [];
  world.particles = [];
  world.blasts = [];
  world.undoStack = [];
  world.partsUsed = 0;
  world.time = 0;
  challenge.build(world);
  return challenge;
}
