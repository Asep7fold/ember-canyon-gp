// hud.js — everything drawn over the world: lap and position boards, the speed
// readout, race clock and lap times, the minimap, countdown lights, title and
// results panels. Panels sit at the screen edges so the interface stays off the road.

import { TRACK, SAMPLE_COUNT, START_INDEX } from './track.js';

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !isFinite(seconds)) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(16,14,12,0.80)';
  ctx.strokeStyle = 'rgba(255,214,150,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
}

export function drawHud(ctx, race, width, height) {
  const player = race.player;
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  // lap + position board, top left
  panel(ctx, 18, 18, 208, 86);
  ctx.fillStyle = '#ffd98f';
  ctx.font = 'bold 30px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.min(player.lap, race.laps)}/${race.laps}`, 34, 56);
  ctx.fillStyle = '#f5efe2';
  ctx.font = 'bold 22px system-ui, sans-serif';
  ctx.fillText(`POS ${race.playerPosition} / ${race.cars.length}`, 34, 88);
  // times board, top right
  panel(ctx, width - 252, 18, 234, 86);
  ctx.fillStyle = '#f5efe2';
  ctx.font = '16px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`TIME  ${formatTime(race.clock)}`, width - 34, 44);
  ctx.fillText(`LAP    ${formatTime(race.clock - player.lapStart)}`, width - 34, 70);
  ctx.fillStyle = '#ffd98f';
  ctx.fillText(`BEST  ${formatTime(player.bestLap)}`, width - 34, 96);
  // speed readout, bottom right: a big number and a bar that fills toward top speed
  panel(ctx, width - 252, height - 118, 234, 100);
  const kmh = Math.round(Math.abs(player.forwardSpeed) * 0.42);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), width - 96, height - 62);
  ctx.font = 'bold 17px system-ui, sans-serif';
  ctx.fillStyle = '#ffd98f';
  ctx.fillText('km/h', width - 34, height - 62);
  const ratio = Math.min(1, Math.abs(player.forwardSpeed) / 424);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(width - 234, height - 44, 198, 10);
  ctx.fillStyle = player.drifting ? '#ff9d45' : '#7dd069';
  ctx.fillRect(width - 234, height - 44, 198 * ratio, 10);
  if (player.drifting) {
    ctx.fillStyle = '#ff9d45';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('DRIFT!', width - 34, height - 128);
  }
  if (player.offRoad && race.state === 'racing') {
    ctx.fillStyle = '#ffb0a0';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('OFF ROAD — SAND IS SLOW', width / 2, height - 26);
  }
  drawMinimap(ctx, race, 18, height - 168);
  ctx.restore();
}

// The whole canyon in miniature: the track outline, the finish tick, car dots.
function drawMinimap(ctx, race, x, y) {
  const w = 208;
  const h = 150;
  panel(ctx, x, y, w, h);
  const scale = Math.min((w - 24) / 4600, (h - 24) / 3200);
  const ox = x + (w - 4600 * scale) / 2;
  const oy = y + (h - 3200 * scale) / 2;
  ctx.strokeStyle = 'rgba(245,239,226,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i <= SAMPLE_COUNT; i += 4) {
    const s = TRACK.samples[i % SAMPLE_COUNT];
    const px = ox + s.x * scale;
    const py = oy + s.y * scale;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  const start = TRACK.samples[START_INDEX];
  ctx.fillStyle = '#ffd98f';
  ctx.fillRect(ox + start.x * scale - 4, oy + start.y * scale - 4, 8, 8);
  for (const car of race.cars) {
    ctx.fillStyle = car === race.player ? '#ffffff' : car.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car === race.player ? 4.4 : 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawCountdown(ctx, race, width, height) {
  const step = Math.ceil(race.countdown);
  ctx.save();
  ctx.textAlign = 'center';
  panel(ctx, width / 2 - 170, 92, 340, 108);
  for (let i = 0; i < 3; i++) {
    const lit = race.countdown > 2 - i || race.state === 'racing';
    ctx.fillStyle = race.state === 'racing' ? '#69d84f' : (lit ? '#e33f2e' : 'rgba(255,255,255,0.14)');
    ctx.beginPath();
    ctx.arc(width / 2 + (i - 1) * 74, 132, 24, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#f5efe2';
  ctx.font = 'bold 21px system-ui, sans-serif';
  ctx.fillText(race.state === 'racing' && race.countdown > 0 ? 'GO!' : 'GET READY', width / 2, 186);
  if (step > 0 && race.state === 'countdown') {
    ctx.fillStyle = 'rgba(255,217,143,0.9)';
    ctx.font = 'bold 64px system-ui, sans-serif';
    ctx.fillText(String(step), width / 2, 300);
  }
  ctx.restore();
}

export function drawTitle(ctx, race, width, height) {
  ctx.save();
  ctx.fillStyle = 'rgba(20,12,6,0.55)';
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98f';
  ctx.font = 'bold 64px system-ui, sans-serif';
  ctx.fillText('EMBER CANYON GP', width / 2, height / 2 - 92);
  ctx.fillStyle = '#f5efe2';
  ctx.font = '22px system-ui, sans-serif';
  ctx.fillText('Three laps of desert asphalt against five rivals.', width / 2, height / 2 - 48);
  ctx.fillText('Brake early for the Dustbowl hairpin. Drift with Space. Sand is slow.', width / 2, height / 2 - 16);
  ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.fillStyle = '#7dd069';
  ctx.fillText('Press ENTER or click to race', width / 2, height / 2 + 42);
  ctx.font = '16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(245,239,226,0.75)';
  ctx.fillText('Steer: ← → or A/D · Accelerate: ↑ or W · Brake: ↓ or S · Handbrake: Space · Restart: R', width / 2, height / 2 + 82);
  ctx.restore();
}

export function drawResults(ctx, race, width, height) {
  ctx.save();
  ctx.fillStyle = 'rgba(20,12,6,0.55)';
  ctx.fillRect(0, 0, width, height);
  const w = 520;
  const h = 96 + race.standings.length * 40;
  const x = width / 2 - w / 2;
  const y = height / 2 - h / 2;
  panel(ctx, x, y, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98f';
  ctx.font = 'bold 34px system-ui, sans-serif';
  ctx.fillText('🏁  FINISH', width / 2, y + 48);
  ctx.font = '19px system-ui, sans-serif';
  race.standings.forEach((car, i) => {
    const rowY = y + 96 + i * 40;
    ctx.fillStyle = car === race.player ? '#ffd98f' : '#f5efe2';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}.  #${car.number} ${car.name}`, x + 36, rowY);
    ctx.textAlign = 'right';
    const detail = car.finishTime !== null
      ? formatTime(car.finishTime)
      : `lap ${Math.min(car.lap, race.laps)} · ${Math.max(0, Math.round((race.player.progress - car.progress)))} m behind`;
    ctx.fillText(detail, x + w - 36, rowY);
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#7dd069';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillText('Press R or click to race again', width / 2, y + h - 18);
  ctx.restore();
}
