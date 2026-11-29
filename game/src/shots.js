// Tumbleworks — deterministic screenshot staging.
// `?shot=tower|bridge|car|challenge` rebuilds a scene, steps the world a
// fixed number of 1/60s slices with a fixed kick, renders once and raises
// window.__shotReady so the screenshot script knows the frame is final.
// No wall-clock time or Math.random enters the staging: the same shot
// always produces the same frame.

import { STEP } from './config.js';
import { detonate, goldBall, step } from './world.js';
import { loadScene } from './scenes.js';
import { loadChallenge } from './challenges.js';
import { buildBridgePlanks } from './scenes.js';

function settle(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) step(world, STEP);
}

export function runShot(world, name, api) {
  if (name === 'tower') {
    const scene = loadScene(world, 'tower');
    api.setScene(scene);
    settle(world, 0.7);
    // The bomb goes off at the foot of the tower, mid-collapse.
    const base = world.bodies.find((b) => b.tag === 'tower-base');
    if (base) detonate(world, base.x, base.y - 10);
    settle(world, 0.45);
  } else if (name === 'bridge') {
    const scene = loadScene(world, 'bridge');
    api.setScene(scene);
    const ball = goldBall(world);
    if (ball) {
      ball.vx = 420;
      ball.vy = -40;
    }
    // Keep 2.6s: later the bridge sags too far and the ball drops.
    settle(world, 2.6);
  } else if (name === 'car') {
    const scene = loadScene(world, 'car');
    api.setScene(scene);
    // The rover launches off the kicker at about 2.9s with motor 9.
    settle(world, 3.0);
  } else if (name === 'challenge') {
    const challenge = loadChallenge(world, 'bridge-gap');
    // Stage the same four-plank bridge the bridge scene uses, then kick
    // the gold ball across it.
    buildBridgePlanks(world);
    world.partsUsed = 4;
    const ball = goldBall(world);
    if (ball) {
      ball.vx = 300;
      ball.vy = -30;
    }
    settle(world, 2.6);
    api.setChallenge(challenge);
  } else {
    const scene = loadScene(world, 'tower');
    api.setScene(scene);
    settle(world, 0.5);
  }
  api.renderOnce();
  window.__shotReady = true;
}
