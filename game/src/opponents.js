// opponents.js — the five rival drivers. Each follows the centreline with its own
// lateral line through corners, brakes for the corner severity the track recorded,
// and rubber-bands gently toward the player so the field stays close all race:
// a runaway leader is reeled in a touch, a stranded rival gets a small tow.

import { sampleAt, SAMPLE_COUNT } from './track.js';
import { SAMPLE_STEP } from './car.js';

export class Rival {
  constructor(car, profile) {
    this.car = car;
    this.topSpeed = profile.topSpeed;
    this.aggression = profile.aggression; // how late it brakes, 0..1
    this.linePhase = profile.linePhase; // where its racing line sits in the lap
    this.lineSwing = profile.lineSwing; // how far it wanders from the centre
  }

  // playerProgress is the race leader reference used for the gentle rubber-band.
  control(dt, raceProgress) {
    const car = this.car;
    const lookAhead = 3 + Math.round(car.speed / SAMPLE_STEP / 6);
    const targetIndex = car.sampleIndex + lookAhead;
    const base = sampleAt(targetIndex);
    const swing = Math.sin((car.progress / SAMPLE_STEP + this.linePhase) * 0.011) * this.lineSwing;
    const tx = base.x + base.nx * swing;
    const ty = base.y + base.ny * swing;

    const want = Math.atan2(ty - car.y, tx - car.x);
    let diff = want - car.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const steer = Math.max(-1, Math.min(1, diff * 2.4));

    // Brake for what is coming: the sharpest corner inside the braking window.
    let worst = 0;
    for (let k = 0; k < 26; k += 3) {
      const s = sampleAt(car.sampleIndex + k + Math.round(car.speed / SAMPLE_STEP / 3));
      if (s.curve > worst) worst = s.curve;
    }
    const cornerSpeed = this.topSpeed * (1 - worst * (0.62 - this.aggression * 0.18));
    let target = Math.min(this.topSpeed, cornerSpeed + 26);

    // Rubber-band: compare this car's race distance with the player's.
    const gap = raceProgress - car.progress;
    if (gap > 700) target *= 1.05;
    if (gap < -700) target *= 0.96;

    const forward = car.forwardSpeed;
    let throttle = 0;
    if (forward < target - 8) throttle = 1;
    else if (forward > target + 26) throttle = -0.85; // braking into the corner
    else throttle = 0.25;
    return { throttle, steer, handbrake: false };
  }
}

// The field: distinct pace and temperament, slowest off the front row so the
// player meets traffic in both directions during the opening lap.
export const RIVAL_PROFILES = [
  { topSpeed: 402, aggression: 0.85, linePhase: 0.0, lineSwing: 30 },
  { topSpeed: 414, aggression: 0.65, linePhase: 2.1, lineSwing: 44 },
  { topSpeed: 394, aggression: 0.95, linePhase: 4.2, lineSwing: 22 },
  { topSpeed: 408, aggression: 0.5, linePhase: 1.3, lineSwing: 52 },
  { topSpeed: 388, aggression: 0.75, linePhase: 5.4, lineSwing: 36 },
];

export const RIVAL_LIVERIES = [
  { color: '#2e7fc2', accent: '#e8f2fa', number: 12, shape: 'wedge', name: 'Vex' },
  { color: '#39a24b', accent: '#10331a', number: 23, shape: 'round', name: 'Marlowe' },
  { color: '#8b46c7', accent: '#f3e8fd', number: 5, shape: 'wing', name: 'Ibis' },
  { color: '#e0a51c', accent: '#33270a', number: 31, shape: 'wedge', name: 'Talon' },
  { color: '#d8d5cc', accent: '#b03030', number: 9, shape: 'round', name: 'Sirocco' },
];

export const PLAYER_LIVERY = { color: '#d8402a', accent: '#fdf3e3', number: 7, shape: 'wing', name: 'You' };
export const PLAYER_TOP_SPEED = 424;
