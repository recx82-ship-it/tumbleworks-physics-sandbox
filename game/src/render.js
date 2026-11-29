// Tumbleworks — the renderer.
// Draws the sky, the scenery, every body, spring, pin and particle, plus
// the challenge banner and goal zones, on a 1280x720 canvas.

import { STAGE_H, STAGE_W } from './config.js';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSky(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, STAGE_H);
  sky.addColorStop(0, '#8ec8e8');
  sky.addColorStop(0.55, '#cfe8f2');
  sky.addColorStop(1, '#f2e6c8');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, STAGE_W, STAGE_H);
  // Soft sun and drifting clouds.
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath();
  ctx.arc(1120, 90, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (const [cx, cy, s] of [[220, 110, 1], [520, 70, 0.7], [860, 150, 0.85]]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, 70 * s, 20 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 40 * s, cy + 8 * s, 46 * s, 15 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Distant hills.
  ctx.fillStyle = '#a8c48a';
  ctx.beginPath();
  ctx.moveTo(0, 620);
  ctx.quadraticCurveTo(320, 520, 640, 600);
  ctx.quadraticCurveTo(960, 660, 1280, 580);
  ctx.lineTo(1280, 720);
  ctx.lineTo(0, 720);
  ctx.closePath();
  ctx.fill();
}

function drawBody(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  if (b.shape === 'circle') {
    const grad = ctx.createRadialGradient(-b.r * 0.3, -b.r * 0.3, b.r * 0.1, 0, 0, b.r);
    grad.addColorStop(0, lighten(b.color));
    grad.addColorStop(1, b.color);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = b.edge;
    ctx.stroke();
    // A spoke so spinning wheels read as spinning.
    if (b.motor !== null && b.motor !== undefined) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(b.r * 0.8, 0);
      ctx.stroke();
      ctx.fillStyle = '#333';
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (b.isGold) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(-b.r * 0.3, -b.r * 0.35, b.r * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const grad = ctx.createLinearGradient(0, -b.h / 2, 0, b.h / 2);
    grad.addColorStop(0, lighten(b.color));
    grad.addColorStop(1, b.color);
    ctx.fillStyle = grad;
    roundRect(ctx, -b.w / 2, -b.h / 2, b.w, b.h, Math.min(5, b.h / 3));
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = b.edge;
    ctx.stroke();
    // Wood grain on planks and crates.
    if (b.material === 'wood') {
      ctx.strokeStyle = 'rgba(90,55,15,0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-b.w / 2 + 5, 0);
      ctx.lineTo(b.w / 2 - 5, 0);
      ctx.stroke();
    }
    if (b.material === 'metal') {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(-b.w / 2 + 4, -b.h / 2 + 3, b.w - 8, 5);
    }
  }
  ctx.restore();
}

// A slightly lighter shade of a hex colour, for the top-lit edge.
function lighten(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, ((n >> 16) & 255) + 42);
  const g = Math.min(255, ((n >> 8) & 255) + 42);
  const b = Math.min(255, (n & 255) + 42);
  return `rgb(${r},${g},${b})`;
}

export function render(ctx, world, view) {
  ctx.clearRect(0, 0, STAGE_W, STAGE_H);
  drawSky(ctx);

  // Goal zone: a glowing patch the challenge asks the player to reach.
  if (view.challenge && view.challenge.goal) {
    const g = view.challenge.goal;
    const pulse = 0.16 + 0.07 * Math.sin(world.time * 3);
    ctx.fillStyle = `rgba(80,220,120,${pulse + 0.12})`;
    ctx.fillRect(g.x, g.y, g.w, g.h);
    ctx.strokeStyle = '#2fae5f';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 6]);
    ctx.strokeRect(g.x, g.y, g.w, g.h);
    ctx.setLineDash([]);
    ctx.fillStyle = '#1d7a3e';
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('GOAL', g.x + g.w / 2, g.y + 30);
  }

  // Springs as taut ropes, pins as bolts.
  ctx.lineWidth = 2.5;
  for (const s of world.springs) {
    const a = anchorOf(s.a, s.ax, s.ay);
    const b = anchorOf(s.b, s.bx, s.by);
    ctx.strokeStyle = s.color || '#e8e0c8';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.fillStyle = '#8a7a4a';
    ctx.beginPath();
    ctx.arc(a.x, a.y, 3, 0, Math.PI * 2);
    ctx.arc(b.x, b.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const p of world.pins) {
    ctx.fillStyle = '#3a3a3a';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d8d8d8';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const b of world.bodies) {
    if (!b.dead) drawBody(ctx, b);
  }

  // Sand grains are tiny; draw them as simple dots to keep the frame fast.
  // (They are bodies too, so drawBody already drew them; nothing extra.)

  // Explosion rings and sparks.
  for (const blast of world.blasts) {
    const t = 1 - blast.life / blast.maxLife;
    ctx.strokeStyle = `rgba(255,140,40,${0.9 * (1 - t)})`;
    ctx.lineWidth = 6 * (1 - t) + 2;
    ctx.beginPath();
    ctx.arc(blast.x, blast.y, blast.radius * (0.2 + 0.8 * t), 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,220,120,${0.8 * (1 - t)})`;
    ctx.beginPath();
    ctx.arc(blast.x, blast.y, blast.radius * 0.35 * (1 - t) + 6, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const pt of world.particles) {
    ctx.fillStyle = `rgba(255,180,60,${Math.max(0, pt.life)})`;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Challenge banner: name, live status line and stars when won.
  if (view.challenge) {
    const status = view.challengeStatus || { done: false, stars: 0, text: '' };
    ctx.fillStyle = 'rgba(20,30,40,0.72)';
    roundRect(ctx, 16, 16, 460, 64, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(view.challenge.name, 30, 42);
    ctx.font = '15px system-ui, sans-serif';
    ctx.fillStyle = status.done ? '#8dff9e' : '#ffe9a8';
    ctx.fillText(status.text, 30, 66);
    if (status.done) {
      ctx.font = '26px system-ui, sans-serif';
      ctx.fillStyle = '#ffd94a';
      ctx.textAlign = 'right';
      ctx.fillText('★'.repeat(status.stars) + '☆'.repeat(3 - status.stars), 460, 46);
      ctx.textAlign = 'left';
    }
  } else if (view.scene) {
    ctx.fillStyle = 'rgba(20,30,40,0.6)';
    roundRect(ctx, 16, 16, 300, 40, 10);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 18px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(view.scene.name, 30, 43);
  }

  // A faint hint line while the spring tool waits for its second body.
  if (view.springArmed) {
    ctx.fillStyle = 'rgba(20,30,40,0.72)';
    roundRect(ctx, 16, STAGE_H - 48, 340, 32, 8);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '15px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Spring armed — click a second body', 28, STAGE_H - 26);
  }
}

function anchorOf(body, lx, ly) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}
