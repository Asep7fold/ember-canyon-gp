// car.js — arcade car physics and the canvas drawing of each car.
// Velocity is kept as a vector and split into forward and lateral parts each step;
// the lateral part is bled off by tyre grip, and the handbrake lowers that grip so
// the tail steps out. Off the asphalt the car drags through sand and slows hard.

import { nearestSample, onRoad, SCENERY, TRACK, SAMPLE_COUNT } from './track.js';

export const CAR_LENGTH = 46;
export const CAR_WIDTH = 24;

export class Car {
  constructor(livery, start) {
    this.color = livery.color;
    this.accent = livery.accent;
    this.number = livery.number;
    this.shape = livery.shape; // 'wedge' | 'round' | 'wing'
    this.name = livery.name;
    this.reset(start);
  }

  reset(start) {
    this.x = start.x;
    this.y = start.y;
    this.heading = start.heading;
    this.vx = 0;
    this.vy = 0;
    this.steer = 0; // -1..1, smoothed
    this.sampleHint = start.index;
    this.sampleIndex = start.index;
    this.progress = 0; // continuous centreline distance travelled, world units
    this.lap = 1;
    this.offRoad = false;
    this.drifting = false;
    this.scrape = 0; // flashes after a rock hit, for the scrape visual
    this.lapStart = 0;
    this.lastLap = null;
    this.bestLap = null;
    this.finished = false;
    this.finishTime = null;
  }

  get speed() {
    return Math.hypot(this.vx, this.vy);
  }

  get forwardSpeed() {
    return this.vx * Math.cos(this.heading) + this.vy * Math.sin(this.heading);
  }

  // control: { throttle: -1..1, steer: -1..1, handbrake: bool }
  update(dt, control, topSpeed) {
    const fx = Math.cos(this.heading);
    const fy = Math.sin(this.heading);
    const forward = this.vx * fx + this.vy * fy;
    const lateralX = this.vx - fx * forward;
    const lateralY = this.vy - fy * forward;

    // Steering bites less as speed rises, and reverses when rolling backwards.
    this.steer += (control.steer - this.steer) * Math.min(1, dt * 9);
    const steerAuthority = 2.35 * Math.min(1, Math.abs(forward) / 130 + 0.12);
    if (Math.abs(forward) > 4) {
      this.heading += this.steer * steerAuthority * dt * Math.sign(forward);
    }

    const grip = control.handbrake ? 0.90 : 0.78; // lateral velocity kept per 1/60 step
    const gripStep = Math.pow(grip, dt * 60);
    let newForward = forward;
    if (control.throttle > 0) newForward += 300 * control.throttle * dt;
    if (control.throttle < 0) {
      newForward += (forward > 12 ? -430 : -170) * -control.throttle * dt;
    }
    newForward -= newForward * (control.handbrake ? 0.55 : 0.16) * dt; // rolling drag
    if (newForward > topSpeed) newForward = Math.max(topSpeed, newForward - 320 * dt);
    if (newForward < -130) newForward = -130;

    const nfx = Math.cos(this.heading);
    const nfy = Math.sin(this.heading);
    this.vx = nfx * newForward + lateralX * gripStep;
    this.vy = nfy * newForward + lateralY * gripStep;
    this.drifting = Math.hypot(lateralX, lateralY) > 68 && Math.abs(forward) > 90;

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    // Where are we on the lap? Track the nearest sample and unwrap its index so
    // progress grows through the start line instead of snapping back to zero.
    const near = nearestSample(this.x, this.y, this.sampleIndex);
    const step = wrapDelta(near.index - this.sampleIndex);
    this.progress += step * SAMPLE_STEP;
    this.sampleIndex = near.index;
    this.sampleHint = near.index;
    this.offRoad = !onRoad(this.x, this.y, near.index);
    if (this.offRoad) {
      this.vx *= Math.pow(0.42, dt);
      this.vy *= Math.pow(0.42, dt);
    }

    // Rocks are canyon furniture: hitting one costs most of your speed.
    for (const rock of SCENERY.rocks) {
      const dx = this.x - rock.x;
      const dy = this.y - rock.y;
      const d2 = dx * dx + dy * dy;
      const rr = rock.r + 13;
      if (d2 < rr * rr && d2 > 0.01) {
        const d = Math.sqrt(d2);
        this.x = rock.x + (dx / d) * rr;
        this.y = rock.y + (dy / d) * rr;
        this.vx *= 0.45;
        this.vy *= 0.45;
        this.scrape = 0.35;
      }
    }
    if (this.scrape > 0) this.scrape -= dt;
    return step;
  }
}

// Average world distance between two neighbouring centreline samples.
export const SAMPLE_STEP = TRACK.totalLength / SAMPLE_COUNT;

function wrapDelta(delta) {
  if (delta > SAMPLE_COUNT / 2) return delta - SAMPLE_COUNT;
  if (delta < -SAMPLE_COUNT / 2) return delta + SAMPLE_COUNT;
  return delta;
}

// Draws one car centred on the origin, nose pointing +x; the caller translates
// and rotates. Liveries differ by silhouette so the field reads at a glance.
export function drawCar(ctx, car) {
  const L = CAR_LENGTH;
  const W = CAR_WIDTH;
  ctx.save();
  // soft shadow
  ctx.fillStyle = 'rgba(40,20,5,0.30)';
  ctx.beginPath();
  ctx.ellipse(3, 5, L * 0.55, W * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  // wheels, the front pair turned with the steering
  ctx.fillStyle = '#17130f';
  const wheel = (x, y, steerAngle) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(steerAngle);
    ctx.fillRect(-6, -3, 12, 6);
    ctx.restore();
  };
  wheel(L * 0.30, -W * 0.52, car.steer * 0.42);
  wheel(L * 0.30, W * 0.52, car.steer * 0.42);
  wheel(-L * 0.32, -W * 0.52, 0);
  wheel(-L * 0.32, W * 0.52, 0);
  // body by silhouette
  ctx.fillStyle = car.color;
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  if (car.shape === 'wedge') {
    ctx.moveTo(L * 0.52, 0);
    ctx.lineTo(L * 0.18, -W * 0.5);
    ctx.lineTo(-L * 0.5, -W * 0.46);
    ctx.lineTo(-L * 0.5, W * 0.46);
    ctx.lineTo(L * 0.18, W * 0.5);
    ctx.closePath();
  } else if (car.shape === 'round') {
    ctx.ellipse(0, 0, L * 0.52, W * 0.5, 0, 0, Math.PI * 2);
  } else {
    ctx.moveTo(L * 0.5, -W * 0.2);
    ctx.lineTo(L * 0.34, -W * 0.5);
    ctx.lineTo(-L * 0.5, -W * 0.5);
    ctx.lineTo(-L * 0.5, W * 0.5);
    ctx.lineTo(L * 0.34, W * 0.5);
    ctx.lineTo(L * 0.5, W * 0.2);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
  // racing stripe and nose accent
  ctx.fillStyle = car.accent;
  ctx.fillRect(-L * 0.46, -3.2, L * 0.8, 6.4);
  ctx.fillRect(L * 0.30, -W * 0.30, L * 0.16, W * 0.6);
  // cockpit glass
  ctx.fillStyle = '#1d2b38';
  ctx.beginPath();
  ctx.ellipse(L * 0.02, 0, L * 0.20, W * 0.30, 0, 0, Math.PI * 2);
  ctx.fill();
  // rear wing on the 'wing' silhouette
  if (car.shape === 'wing') {
    ctx.fillStyle = car.accent;
    ctx.fillRect(-L * 0.56, -W * 0.58, 6, W * 1.16);
  }
  // number roundel
  ctx.fillStyle = '#f7f2e6';
  ctx.beginPath();
  ctx.arc(-L * 0.26, 0, 7.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#22201c';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.number), -L * 0.26, 0.5);
  // scrape flash: a pale burst on the flank right after a rock strike
  if (car.scrape > 0) {
    ctx.fillStyle = `rgba(255,240,200,${Math.min(1, car.scrape * 2.4)})`;
    ctx.beginPath();
    ctx.arc(L * 0.1, W * 0.5, 9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
