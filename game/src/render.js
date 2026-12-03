// render.js — paints the canyon world: sand, mesas, the asphalt ribbon with its
// kerbs, the chequered start line, scenery, tyre marks, dust and the cars.
// The camera follows the player with a look-ahead toward the velocity, and the
// whole world is drawn from the track samples so what you see is the road you drive.

import { TRACK, SAMPLE_COUNT, ROAD_HALF, SCENERY, WORLD, START_INDEX } from './track.js';
import { drawCar } from './car.js';

export class Camera {
  constructor() {
    this.x = 0;
    this.y = 0;
  }

  follow(car, dt) {
    const lead = 0.34;
    const tx = car.x + car.vx * lead;
    const ty = car.y + car.vy * lead;
    const k = Math.min(1, dt * 4.2);
    this.x += (tx - this.x) * k;
    this.y += (ty - this.y) * k;
  }

  snapTo(car) {
    this.x = car.x;
    this.y = car.y;
  }
}

function roadPath(ctx) {
  ctx.beginPath();
  const s = TRACK.samples;
  ctx.moveTo(s[0].x, s[0].y);
  for (let i = 1; i < SAMPLE_COUNT; i++) ctx.lineTo(s[i].x, s[i].y);
  ctx.closePath();
}

function drawGround(ctx, view) {
  ctx.fillStyle = '#c98a4b';
  ctx.fillRect(view.left, view.top, view.width, view.height);
  // sun-baked patches, fixed positions so the desert does not swim
  ctx.fillStyle = 'rgba(160,102,48,0.35)';
  for (let i = 0; i < 26; i++) {
    const x = ((i * 733) % WORLD.width);
    const y = ((i * 1151) % WORLD.height);
    if (x < view.left - 300 || x > view.right + 300 || y < view.top - 300 || y > view.bottom + 300) continue;
    ctx.beginPath();
    ctx.ellipse(x, y, 190 + (i % 5) * 47, 120 + (i % 3) * 39, i, 0, Math.PI * 2);
    ctx.fill();
  }
  // pebble speckle
  ctx.fillStyle = 'rgba(120,74,32,0.5)';
  for (let i = 0; i < 380; i++) {
    const x = ((i * 389) % WORLD.width);
    const y = ((i * 641) % WORLD.height);
    if (x < view.left || x > view.right || y < view.top || y > view.bottom) continue;
    ctx.fillRect(x, y, 3.4, 3.4);
  }
}

function drawMesas(ctx, view) {
  for (const mesa of SCENERY.mesas) {
    if (mesa.x + mesa.r < view.left || mesa.x - mesa.r > view.right || mesa.y + mesa.r < view.top || mesa.y - mesa.r > view.bottom) continue;
    ctx.fillStyle = 'rgba(90,45,20,0.35)';
    ctx.beginPath();
    ctx.ellipse(mesa.x + 16, mesa.y + 22, mesa.r, mesa.r * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = mesa.shade > 0.5 ? '#a5502f' : '#b25a33';
    ctx.beginPath();
    ctx.ellipse(mesa.x, mesa.y, mesa.r, mesa.r * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c97a45';
    ctx.beginPath();
    ctx.ellipse(mesa.x, mesa.y - mesa.r * 0.16, mesa.r * 0.62, mesa.r * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRoad(ctx) {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // kerbs: a pale base, then red dashes over it, alternating all the way round
  ctx.strokeStyle = '#efe7d6';
  ctx.lineWidth = ROAD_HALF * 2 + 18;
  roadPath(ctx);
  ctx.stroke();
  ctx.strokeStyle = '#c23a2a';
  ctx.setLineDash([30, 30]);
  roadPath(ctx);
  ctx.stroke();
  ctx.setLineDash([]);
  // asphalt
  ctx.strokeStyle = '#3f3b38';
  ctx.lineWidth = ROAD_HALF * 2;
  roadPath(ctx);
  ctx.stroke();
  // worn centre line
  ctx.strokeStyle = 'rgba(240,235,220,0.28)';
  ctx.lineWidth = 5;
  ctx.setLineDash([36, 44]);
  roadPath(ctx);
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawStartLine(ctx) {
  const s = TRACK.samples[START_INDEX];
  const rows = 3;
  const cols = 8;
  const cellW = (ROAD_HALF * 2) / cols;
  const cellL = 13;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(Math.atan2(s.ty, s.tx));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f4f1e8' : '#1c1a17';
      ctx.fillRect(-cellL * rows / 2 + r * cellL, -ROAD_HALF + c * cellW, cellL, cellW);
    }
  }
  ctx.restore();
}

function drawScenery(ctx, view) {
  for (const rock of SCENERY.rocks) {
    if (rock.x < view.left - 60 || rock.x > view.right + 60 || rock.y < view.top - 60 || rock.y > view.bottom + 60) continue;
    ctx.fillStyle = rock.shade > 0.5 ? '#8d8378' : '#7a6f62';
    ctx.beginPath();
    ctx.moveTo(rock.x - rock.r, rock.y + rock.r * 0.6);
    ctx.lineTo(rock.x - rock.r * 0.4, rock.y - rock.r * 0.8);
    ctx.lineTo(rock.x + rock.r * 0.5, rock.y - rock.r * 0.5);
    ctx.lineTo(rock.x + rock.r, rock.y + rock.r * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.moveTo(rock.x - rock.r * 0.4, rock.y - rock.r * 0.8);
    ctx.lineTo(rock.x + rock.r * 0.5, rock.y - rock.r * 0.5);
    ctx.lineTo(rock.x, rock.y + rock.r * 0.1);
    ctx.closePath();
    ctx.fill();
  }
  for (const cactus of SCENERY.cacti) {
    if (cactus.x < view.left - 40 || cactus.x > view.right + 40 || cactus.y < view.top - 40 || cactus.y > view.bottom + 40) continue;
    ctx.fillStyle = '#3e7d3a';
    const s = cactus.s;
    ctx.fillRect(cactus.x - 4 * s, cactus.y - 22 * s, 8 * s, 26 * s);
    ctx.fillRect(cactus.x - 13 * s, cactus.y - 16 * s, 6 * s, 12 * s);
    ctx.fillRect(cactus.x + 7 * s, cactus.y - 19 * s, 6 * s, 15 * s);
    ctx.fillRect(cactus.x - 13 * s, cactus.y - 16 * s, 9 * s, 5 * s);
    ctx.fillRect(cactus.x + 4 * s, cactus.y - 19 * s, 9 * s, 5 * s);
  }
}

// marks: fading tyre-dark strokes left by drifting cars; dust: soft puffs.
export function drawEffects(ctx, marks, dust) {
  for (const mark of marks) {
    ctx.strokeStyle = `rgba(28,24,20,${0.34 * mark.life})`;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(mark.x1, mark.y1);
    ctx.lineTo(mark.x2, mark.y2);
    ctx.stroke();
  }
  for (const puff of dust) {
    ctx.fillStyle = `rgba(216,178,124,${0.30 * puff.life})`;
    ctx.beginPath();
    ctx.arc(puff.x, puff.y, puff.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawWorld(ctx, camera, cars, marks, dust, width, height) {
  const view = {
    left: camera.x - width / 2, right: camera.x + width / 2,
    top: camera.y - height / 2, bottom: camera.y + height / 2,
    width, height,
  };
  ctx.save();
  ctx.translate(width / 2 - camera.x, height / 2 - camera.y);
  drawGround(ctx, view);
  drawMesas(ctx, view);
  drawRoad(ctx);
  drawStartLine(ctx);
  drawScenery(ctx, view);
  drawEffects(ctx, marks, dust);
  for (const car of cars) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.heading);
    drawCar(ctx, car);
    ctx.restore();
  }
  ctx.restore();
}
