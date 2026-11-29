// Tumbleworks — mouse and keyboard input.
// Turns pointer gestures into tool actions and wires the keyboard
// shortcuts. The canvas is the stage; all coordinates are converted from
// screen pixels into stage coordinates before use.

import { pushUndo, removeBody, spawnBall, spawnBox, spawnSand, spawnWheel, detonate } from './world.js';
import { localToWorld, makeBox, makePin, makeSpring } from './physics.js';

export function createInput(canvas, world, hooks) {
  const state = {
    tool: 'grab',
    down: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    grabBody: null,
    grabAnchor: null,
    grabSpring: null,
    springFirst: null,
    springAnchor: null,
  };

  function toStage(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  // The topmost dynamic body near a point (static scenery is not grabbed).
  function pickBody(x, y, radius = 26) {
    let best = null;
    let bestDist = radius;
    for (const b of world.bodies) {
      if (b.static || b.dead) continue;
      const d = Math.hypot(b.x - x, b.y - y);
      const reach = b.shape === 'circle' ? b.r + 8 : b.r + 4;
      if (d < Math.max(bestDist, reach) && d < bestDist + reach) {
        if (d < bestDist || (best && d < Math.hypot(best.x - x, best.y - y))) {
          best = b;
          bestDist = d;
        }
      }
    }
    return best;
  }

  function nearestBody(x, y, radius = 60) {
    let best = null;
    let bestDist = radius;
    for (const b of world.bodies) {
      if (b.dead) continue;
      const d = Math.hypot(b.x - x, b.y - y);
      if (d < bestDist) {
        best = b;
        bestDist = d;
      }
    }
    return best;
  }

  function onDown(event) {
    const p = toStage(event);
    state.down = true;
    state.startX = p.x;
    state.startY = p.y;
    state.lastX = p.x;
    state.lastY = p.y;
    const tool = state.tool;

    if (tool === 'grab') {
      const body = pickBody(p.x, p.y);
      if (body) {
        state.grabBody = body;
        state.grabAnchor = localToWorld(body, 0, 0);
        const local = { x: 0, y: 0 };
        // Hold the body by the point the player grabbed.
        const grabbed = { x: p.x - body.x, y: p.y - body.y };
        const c = Math.cos(-body.angle);
        const s = Math.sin(-body.angle);
        local.x = grabbed.x * c - grabbed.y * s;
        local.y = grabbed.x * s + grabbed.y * c;
        state.grabAnchor = local;
        state.grabSpring = { body, lx: local.x, ly: local.y, x: p.x, y: p.y };
        hooks.onGrab && hooks.onGrab();
      }
      return;
    }

    if (tool === 'ball') {
      pushUndo(world);
      spawnBall(world, p.x, p.y, { r: 18, material: 'rubber' });
      world.partsUsed++;
      hooks.onPlace && hooks.onPlace();
      return;
    }
    if (tool === 'box') {
      pushUndo(world);
      spawnBox(world, p.x, p.y, 44, 44, { material: 'wood' });
      world.partsUsed++;
      hooks.onPlace && hooks.onPlace();
      return;
    }
    if (tool === 'wheel') {
      pushUndo(world);
      spawnWheel(world, p.x, p.y, { motor: 6 });
      world.partsUsed++;
      hooks.onPlace && hooks.onPlace();
      return;
    }
    if (tool === 'bomb') {
      pushUndo(world);
      detonate(world, p.x, p.y);
      world.partsUsed++;
      hooks.onBomb && hooks.onBomb();
      return;
    }
    if (tool === 'sand') {
      pushUndo(world);
      spawnSand(world, p.x, p.y);
      hooks.onPlace && hooks.onPlace();
      return;
    }
    if (tool === 'eraser') {
      const body = nearestBody(p.x, p.y, 60);
      if (body && !body.static) {
        pushUndo(world);
        removeBody(world, body);
        hooks.onErase && hooks.onErase();
      }
      return;
    }
    if (tool === 'pin') {
      const body = nearestBody(p.x, p.y, 70);
      if (body && !body.static) {
        pushUndo(world);
        const local = { x: 0, y: 0 };
        const dx = p.x - body.x;
        const dy = p.y - body.y;
        const c = Math.cos(-body.angle);
        const s = Math.sin(-body.angle);
        local.x = dx * c - dy * s;
        local.y = dx * s + dy * c;
        world.pins.push(makePin(body, local.x, local.y, p.x, p.y, {}));
        world.partsUsed++;
        hooks.onPlace && hooks.onPlace();
      }
      return;
    }
    if (tool === 'spring') {
      const body = nearestBody(p.x, p.y, 70);
      if (!body) return;
      const dx = p.x - body.x;
      const dy = p.y - body.y;
      const c = Math.cos(-body.angle);
      const s = Math.sin(-body.angle);
      const local = { x: dx * c - dy * s, y: dx * s + dy * c };
      if (!state.springFirst) {
        state.springFirst = body;
        state.springAnchor = local;
        hooks.onSpringArm && hooks.onSpringArm();
      } else {
        pushUndo(world);
        world.springs.push(makeSpring(state.springFirst, body, state.springAnchor.x, state.springAnchor.y, local.x, local.y, {}));
        world.partsUsed++;
        state.springFirst = null;
        state.springAnchor = null;
        hooks.onPlace && hooks.onPlace();
      }
    }
  }

  function onMove(event) {
    const p = toStage(event);
    state.lastX = p.x;
    state.lastY = p.y;
    if (state.tool === 'sand' && state.down) {
      spawnSand(world, p.x, p.y);
      return;
    }
    if (state.grabSpring) {
      state.grabSpring.x = p.x;
      state.grabSpring.y = p.y;
    }
  }

  function onUp(event) {
    const p = toStage(event);
    if (state.tool === 'plank' && state.down) {
      const dx = p.x - state.startX;
      const dy = p.y - state.startY;
      const len = Math.hypot(dx, dy);
      if (len > 24) {
        pushUndo(world);
        const clamped = Math.max(60, Math.min(180, len));
        const angle = Math.atan2(dy, dx);
        const cx = (state.startX + p.x) / 2;
        const cy = (state.startY + p.y) / 2;
        const plank = makeBox(cx, cy, clamped, 12, { material: 'wood', angle, tag: 'plank' });
        world.bodies.push(plank);
        world.partsUsed++;
        hooks.onPlace && hooks.onPlace();
      }
    }
    if (state.tool === 'plank' && state.down && Math.hypot(p.x - state.startX, p.y - state.startY) <= 24) {
      // A plain click still lays a standard plank.
      pushUndo(world);
      world.bodies.push(makeBox(p.x, p.y, 100, 12, { material: 'wood', tag: 'plank' }));
      world.partsUsed++;
      hooks.onPlace && hooks.onPlace();
    }
    state.down = false;
    if (state.grabSpring) state.grabSpring = null;
    state.grabBody = null;
  }

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);

  // Each frame, the grab spring pulls its body toward the pointer.
  function applyGrab(dt) {
    const g = state.grabSpring;
    if (!g) return;
    const anchor = localToWorld(g.body, g.lx, g.ly);
    const dx = g.x - anchor.x;
    const dy = g.y - anchor.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.001) return;
    const pull = Math.min(dist * 18, 1400);
    g.body.vx += (dx / dist) * pull * dt * 8;
    g.body.vy += (dy / dist) * pull * dt * 8;
    g.body.av *= 1 - 3 * dt;
  }

  function setTool(id) {
    state.tool = id;
    state.springFirst = null;
    state.springAnchor = null;
    state.grabSpring = null;
  }

  function keyDown(event) {
    if (event.key === 'Escape') {
      state.springFirst = null;
      state.springAnchor = null;
    }
  }
  window.addEventListener('keydown', keyDown);

  return {
    state,
    setTool,
    applyGrab,
    toStage,
  };
}
