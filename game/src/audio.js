// audio.js — every sound is synthesised with WebAudio: an engine hum that follows
// speed, wind, a skid hiss while drifting, countdown beeps and a finish jingle.
// No audio files, so the game stays fully offline. Sound starts on first input,
// which is when browsers allow an AudioContext to run.

export class EngineAudio {
  constructor() {
    this.ctx = null;
    this.engineOsc = null;
    this.engineGain = null;
    this.skidGain = null;
    this.started = false;
  }

  start() {
    if (this.started) return;
    this.started = true;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.ctx = ctx;
      const engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.value = 55;
      const sub = ctx.createOscillator();
      sub.type = 'square';
      sub.frequency.value = 28;
      const subGain = ctx.createGain();
      subGain.gain.value = 0.5;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      osc.connect(filter);
      sub.connect(subGain);
      subGain.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      osc.start();
      sub.start();
      this.engineOsc = osc;
      this.engineSub = sub;
      this.engineFilter = filter;
      this.engineGain = engineGain;
      // skid: filtered noise, silent until the tyres let go
      const noise = ctx.createBufferSource();
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      noise.buffer = buffer;
      noise.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 900;
      const skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      noise.connect(skidFilter);
      skidFilter.connect(skidGain);
      skidGain.connect(ctx.destination);
      noise.start();
      this.skidGain = skidGain;
    } catch {
      this.ctx = null; // no audio device: the race runs silent
    }
  }

  // speedRatio 0..1 of the car's top speed; drifting raises the skid hiss.
  update(speedRatio, drifting, running) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = 50 + speedRatio * 165;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.06);
    this.engineSub.frequency.setTargetAtTime(rpm / 2, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(320 + speedRatio * 900, t, 0.08);
    this.engineGain.gain.setTargetAtTime(running ? 0.05 + speedRatio * 0.05 : 0, t, 0.09);
    this.skidGain.gain.setTargetAtTime(drifting ? 0.045 : 0, t, 0.05);
  }

  beep(final = false) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = final ? 880 : 440;
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (final ? 0.5 : 0.22));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (final ? 0.55 : 0.25));
  }

  jingle() {
    if (!this.ctx) return;
    const notes = [523, 659, 784, 1046];
    notes.forEach((freq, i) => {
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const at = ctx.currentTime + i * 0.13;
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.11, at + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, at + 0.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(at);
      osc.stop(at + 0.45);
    });
  }
}
