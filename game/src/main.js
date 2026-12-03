// main.js — the Ember Canyon GP race itself: grid, countdown, laps, positions,
// effects and the state machine (title -> countdown -> racing -> finished).
// It also renders the deterministic scenes the screenshots are taken from:
// open the page with ?shot=grid, ?shot=race, ?shot=drift or ?shot=finish and the
// race freezes on that moment, so a screenshot is a real render of this code.

import { gridSlot, TRACK, SAMPLE_COUNT } from './track.js';
import { Car, SAMPLE_STEP } from './car.js';
import { Rival, RIVAL_PROFILES, RIVAL_LIVERIES, PLAYER_LIVERY, PLAYER_TOP_SPEED } from './opponents.js';
import { Input } from './input.js';
import { EngineAudio } from './audio.js';
import { Camera, drawWorld } from './render.js';
import { drawHud, drawCountdown, drawTitle, drawResults } from './hud.js';

const WIDTH = 1280;
const HEIGHT = 720;
const LAPS = 3;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = new Input(canvas);
const audio = new EngineAudio();

class Race {
  constructor() {
    this.reset();
  }

  reset() {
    this.cars = [];
    this.rivals = [];
    // Grid order: two rivals on the front row, the player fourth, so the first
    // corners always have traffic to read.
    const order = [0, 1, 2, 'player', 3, 4];
    order.forEach((who, slot) => {
      if (who === 'player') {
        this.player = new Car(PLAYER_LIVERY, gridSlot(slot));
        this.cars.push(this.player);
      } else {
        const car = new Car(RIVAL_LIVERIES[who], gridSlot(slot));
        this.rivals.push(new Rival(car, RIVAL_PROFILES[who]));
        this.cars.push(car);
      }
    });
    // Progress starts at zero on the grid; the first crossing of the line arms lap 1.
    for (const car of this.cars) {
      car.progress = 0;
      car.lap = 1;
      car.lapStart = 0;
      car.armed = false;
    }
    this.state = 'title';
    this.laps = LAPS;
    this.countdown = 3.2;
    this.clock = 0;
    this.lastCountdownStep = 4;
    this.marks = [];
    this.dust = [];
    this.camera = new Camera();
    this.camera.snapTo(this.player);
    this.playerPosition = 4;
    this.standings = [...this.cars];
  }

  startRace() {
    this.reset();
    this.state = 'countdown';
    this.countdown = 3.2;
    audio.start();
  }

  playerControl() {
    return {
      throttle: (input.up ? 1 : 0) - (input.down ? 1 : 0),
      steer: input.steerAxis(),
      handbrake: input.handbrake,
    };
  }

  update(dt) {
    if (this.state === 'title' || this.state === 'finished') {
      if (input.take('confirmPressed') || input.take('restartPressed')) this.startRace();
      return;
    }
    if (this.state === 'countdown') {
      this.countdown -= dt;
      const step = Math.ceil(this.countdown);
      if (step !== this.lastCountdownStep && step >= 1) {
        this.lastCountdownStep = step;
        audio.beep(false);
      }
      if (this.countdown <= 0) {
        this.state = 'racing';
        this.countdown = 0.8; // the GO light lingers a moment
        audio.beep(true);
      }
      this.camera.follow(this.player, dt);
      return;
    }
    if (this.state === 'racing' && this.countdown > 0) this.countdown -= dt;
    this.clock += dt;

    const control = this.playerControl();
    this.player.update(dt, control, PLAYER_TOP_SPEED);
    for (const rival of this.rivals) {
      rival.car.update(dt, rival.control(dt, this.player.progress), rival.topSpeed);
    }
    this.updateLaps();
    this.updateStandings();
    this.spawnEffects(dt);
    this.camera.follow(this.player, dt);
    audio.update(Math.abs(this.player.forwardSpeed) / PLAYER_TOP_SPEED, this.player.drifting, true);
  }

  // A lap counts when a car crosses the start line after covering most of the
  // lap distance since the last crossing (which also arms the first lap).
  updateLaps() {
    const lapLength = TRACK.totalLength;
    for (const car of this.cars) {
      const lapProgress = car.progress - (car.lap - 1) * lapLength;
      if (!car.armed && car.progress > -40) car.armed = true;
      if (car.armed && lapProgress >= lapLength) {
        const lapTime = this.clock - car.lapStart;
        car.lastLap = lapTime;
        if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
        car.lapStart = this.clock;
        car.lap += 1;
        if (car.lap > LAPS && !car.finished) {
          car.finished = true;
          car.finishTime = this.clock;
          if (car === this.player) {
            this.state = 'finished';
            this.updateStandings();
            audio.jingle();
            audio.update(0, false, false);
          }
        }
      }
    }
  }

  updateStandings() {
    this.standings = [...this.cars].sort((a, b) => b.progress - a.progress);
    this.playerPosition = this.standings.indexOf(this.player) + 1;
  }

  spawnEffects(dt) {
    for (const car of this.cars) {
      const fx = Math.cos(car.heading);
      const fy = Math.sin(car.heading);
      const rearX = car.x - fx * 16;
      const rearY = car.y - fy * 16;
      const sideX = -fy;
      const sideY = fx;
      if (car.drifting) {
        for (const side of [-1, 1]) {
          this.marks.push({
            x1: rearX + sideX * 10 * side, y1: rearY + sideY * 10 * side,
            x2: rearX + sideX * 10 * side - car.vx * dt, y2: rearY + sideY * 10 * side - car.vy * dt,
            life: 1,
          });
        }
      }
      if ((car.offRoad && car.speed > 60) || (car.drifting && car.offRoad)) {
        this.dust.push({ x: rearX, y: rearY, r: 7 + Math.random() * 9, life: 1 });
      }
    }
    for (const mark of this.marks) mark.life -= dt * 0.05;
    this.marks = this.marks.filter((m) => m.life > 0.25);
    for (const puff of this.dust) {
      puff.life -= dt * 1.4;
      puff.r += dt * 16;
    }
    this.dust = this.dust.filter((p) => p.life > 0);
  }

  draw() {
    drawWorld(ctx, this.camera, this.cars, this.marks, this.dust, WIDTH, HEIGHT);
    drawHud(ctx, this, WIDTH, HEIGHT);
    if (this.state === 'countdown' || (this.state === 'racing' && this.countdown > 0)) {
      drawCountdown(ctx, this, WIDTH, HEIGHT);
    }
    if (this.state === 'title') drawTitle(ctx, this, WIDTH, HEIGHT);
    if (this.state === 'finished') drawResults(ctx, this, WIDTH, HEIGHT);
    // speed vignette: the frame edges darken as the car stretches its legs
    const ratio = Math.abs(this.player.forwardSpeed) / PLAYER_TOP_SPEED;
    if (ratio > 0.72 && this.state === 'racing') {
      const grad = ctx.createRadialGradient(WIDTH / 2, HEIGHT / 2, HEIGHT * 0.42, WIDTH / 2, HEIGHT / 2, HEIGHT * 0.86);
      grad.addColorStop(0, 'rgba(30,10,0,0)');
      grad.addColorStop(1, `rgba(30,10,0,${(ratio - 0.72) * 0.9})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }
  }
}

const race = new Race();

// --- screenshot scenes -------------------------------------------------------
// Each scene places the field at a scripted moment and draws a few physics steps
// so tyres, dust and marks settle; the render is then frozen for the capture.
function placeCar(car, progress, lateral, headingKick = 0) {
  const idx = ((Math.round(progress / SAMPLE_STEP) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
  const s = TRACK.samples[idx];
  car.x = s.x + s.nx * lateral;
  car.y = s.y + s.ny * lateral;
  car.heading = Math.atan2(s.ty, s.tx) + headingKick;
  const sp = 330;
  car.vx = Math.cos(car.heading) * sp;
  car.vy = Math.sin(car.heading) * sp;
  car.sampleIndex = idx;
  car.progress = progress;
}

function buildScene(name) {
  race.reset();
  race.state = 'racing';
  race.countdown = 0; // scenes are mid-race: no start lights except in the grid scene
  race.clock = 47.3;
  const lapLength = TRACK.totalLength;
  if (name === 'grid') {
    race.state = 'countdown';
    race.countdown = 2.4;
    race.clock = 0;
    race.camera.snapTo(race.player);
    race.camera.y -= 30;
    return;
  }
  if (name === 'race') {
    // Mid second lap: the player chases two rivals into the east esses.
    const base = lapLength + lapLength * 0.52;
    placeCar(race.player, base, -18);
    placeCar(race.cars[0], base + 210, 22);
    placeCar(race.cars[1], base + 330, -30);
    placeCar(race.cars[2], base + 90, 40);
    placeCar(race.cars[4], base - 260, 12);
    placeCar(race.cars[5], base - 430, -8);
    race.player.lap = 2;
    race.player.bestLap = 61.204;
    race.player.lapStart = race.clock - 22.6;
    race.updateStandings();
    race.camera.snapTo(race.player);
    return;
  }
  if (name === 'drift') {
    // The Dustbowl hairpin, tail out, dust up, marks already laid behind.
    const base = lapLength * 0.78;
    placeCar(race.player, base, 6, 0.42);
    race.player.drifting = true;
    placeCar(race.cars[1], base + 260, -20);
    placeCar(race.cars[4], base - 200, 26);
    race.player.lap = 2;
    race.player.bestLap = 61.204;
    race.player.lapStart = race.clock - 38.1;
    for (let i = 0; i < 26; i++) {
      const back = i * 13;
      const idx = ((Math.round((base - back) / SAMPLE_STEP) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
      const s = TRACK.samples[idx];
      race.marks.push({ x1: s.x + s.nx * 2, y1: s.y + s.ny * 2, x2: s.x + s.nx * 16, y2: s.y + s.ny * 16, life: 1 });
      if (i % 3 === 0) race.dust.push({ x: s.x, y: s.y, r: 8 + i * 0.5, life: 0.7 });
    }
    race.updateStandings();
    race.camera.snapTo(race.player);
    return;
  }
  if (name === 'finish') {
    // Over the line to win: the flag moment, results about to settle.
    const base = lapLength * 3 - 30;
    placeCar(race.player, base + 60, 0);
    placeCar(race.cars[0], base - 150, 18);
    placeCar(race.cars[2], base - 320, -24);
    placeCar(race.cars[1], base - 700, 8);
    placeCar(race.cars[4], base - 1250, -14);
    placeCar(race.cars[5], base - 1900, 20);
    for (const car of race.cars) car.lap = 3;
    race.player.lap = 3;
    race.player.bestLap = 59.873;
    race.player.lapStart = race.clock - 60.4;
    race.player.finished = true;
    race.player.finishTime = race.clock;
    race.state = 'finished';
    race.updateStandings();
    race.camera.snapTo(race.player);
    return;
  }
  race.state = 'title';
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  buildScene(shot);
  race.draw();
  window.__shotReady = true;
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    race.update(dt);
    race.draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
