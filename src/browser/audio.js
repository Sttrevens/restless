// Synthesised nocturnal soundscape: bedroom tone, ticking clock tied to racing
// thoughts, warm adaptive pad, subtle breathing/heartbeat while closing eyes,
// and an intimate apartment room reverb bus so every sound sits in real space.

const SCENES = {
  bedroom: { chord: [174.6, 220, 261.6, 329.6], noise: 480, pad: 0.48, wet: 0.24 },
  water: { chord: [146.8, 220, 277.2, 329.6], noise: 220, pad: 0.65, wet: 0.44 },
  sofa: { chord: [130.8, 196, 246.9, 311.1], noise: 380, pad: 0.58, wet: 0.34 },
  toilet: { chord: [138.6, 207.7, 261.6, 311.1], noise: 340, pad: 0.55, wet: 0.48 },
  chair: { chord: [164.8, 246.9, 293.7, 370], noise: 300, pad: 0.58, wet: 0.42 },
  floor: { chord: [110, 164.8, 220, 261.6], noise: 190, pad: 0.68, wet: 0.36 },
  dawn: { chord: [196, 246.9, 293.7, 370], noise: 680, pad: 0.42, wet: 0.22 },
  asleep: { chord: [130.8, 196, 261.6, 329.6], noise: 240, pad: 0.72, wet: 0.52 },
};

function makeNightImpulse(ctx, dur = 1.6, decay = 2.8) {
  const len = Math.ceil(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  let s = 48271;
  const rnd = () => ((s = (Math.imul(1664525, s) + 1013904223) >>> 0) / 2147483648) - 1;
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / len;
      lp = lp * 0.76 + rnd() * 0.24;
      d[i] = lp * Math.pow(1 - t, decay) * (1 - Math.exp(-i / (ctx.sampleRate * 0.018)));
    }
  }
  return buf;
}

export function createAudio() {
  let ctx = null, master, buses, reverb, wetGain, pad = [], padFilter, noiseFilter, noiseGain;
  let volume = 0.7, tension = 0, drowsy = 0, eyesClosed = 0, nextTick = 0, nextPulse = 0, tickAlt = false, sceneName = 'bedroom', ticking = true;

  function start() {
    if (ctx) { ctx.resume(); return; }
    ctx = new AudioContext();
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10; limiter.ratio.value = 12; limiter.attack.value = 0.003; limiter.release.value = 0.25;
    master = ctx.createGain(); master.gain.value = volume * volume;
    master.connect(limiter).connect(ctx.destination);

    reverb = ctx.createConvolver();
    reverb.buffer = makeNightImpulse(ctx);
    wetGain = ctx.createGain();
    wetGain.gain.value = 0.24;
    reverb.connect(wetGain).connect(master);

    buses = {};
    for (const [k, v] of Object.entries({ music: 0.32, amb: 0.48, sfx: 0.78 })) {
      buses[k] = ctx.createGain();
      buses[k].gain.value = v;
      buses[k].connect(master);
      if (k !== 'amb') buses[k].connect(reverb);
    }

    padFilter = ctx.createBiquadFilter(); padFilter.type = 'lowpass'; padFilter.frequency.value = 500; padFilter.Q.value = 0.6;
    const padGain = ctx.createGain(); padGain.gain.value = 0.5; padFilter.connect(padGain).connect(buses.music);
    pad.gain = padGain;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.065;
    const lfoAmt = ctx.createGain(); lfoAmt.gain.value = 110;
    lfo.connect(lfoAmt).connect(padFilter.frequency); lfo.start();
    for (let i = 0; i < 8; i++) {
      const o = ctx.createOscillator();
      o.type = i % 2 ? 'triangle' : 'sawtooth';
      o.detune.value = (i % 2 ? 6.5 : -6.5) + Math.random() * 2.5;
      const g = ctx.createGain(); g.gain.value = i % 2 ? 0.07 : 0.03;
      o.connect(g).connect(padFilter); o.start(); pad.push(o);
    }

    const len = ctx.sampleRate * 4, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.2; }
    const noise = ctx.createBufferSource(); noise.buffer = buf; noise.loop = true;
    noiseFilter = ctx.createBiquadFilter(); noiseFilter.type = 'lowpass'; noiseFilter.frequency.value = 480;
    noiseGain = ctx.createGain(); noiseGain.gain.value = 0.4;
    noise.connect(noiseFilter).connect(noiseGain).connect(buses.amb); noise.start();

    setScene(sceneName, 0.01);
    nextTick = ctx.currentTime + 0.5;
    nextPulse = ctx.currentTime + 1.0;
  }

  function setScene(name, glide = 2.5) {
    sceneName = name;
    if (!ctx) return;
    const s = SCENES[name], t = ctx.currentTime;
    pad.forEach((o, i) => o.frequency.setTargetAtTime(s.chord[Math.floor(i / 2) % 4] * (i >= 6 ? 2 : 1), t, glide / 3));
    noiseFilter.frequency.setTargetAtTime(s.noise, t, glide / 3);
    pad.gain.gain.setTargetAtTime(s.pad, t, glide / 3);
    wetGain.gain.setTargetAtTime(s.wet, t, glide / 3);
  }

  function env(node, t, a, peak, dcy) {
    node.gain.setValueAtTime(0.0001, t);
    node.gain.exponentialRampToValueAtTime(peak, t + a);
    node.gain.exponentialRampToValueAtTime(0.0001, t + a + dcy);
  }

  function tone(freq, { type = 'sine', a = 0.005, peak = 0.3, dcy = 0.3, to = null, bus = 'sfx', at = 0 } = {}) {
    if (!ctx) return;
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + a + dcy);
    env(g, t, a, peak, dcy);
    o.connect(g).connect(buses[bus]);
    o.start(t); o.stop(t + a + dcy + 0.05);
  }

  function hiss(dur, freq, peak, { type = 'bandpass', q = 1, at = 0 } = {}) {
    if (!ctx) return;
    const t = ctx.currentTime + at, n = ctx.createBufferSource(), len = Math.ceil(ctx.sampleRate * dur), b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    n.buffer = b; const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); env(g, t, 0.004, peak, dur);
    n.connect(f).connect(g).connect(buses.sfx); n.start(t);
  }

  return {
    start, setScene,
    setPaused(value) { if (ctx) (value ? ctx.suspend() : ctx.resume()).catch(() => {}); },
    setVolume(v) { volume = v; if (master) master.gain.setTargetAtTime(v * v, ctx.currentTime, 0.05); },
    setTicking(on) { ticking = on; },
    setEyes(v) { eyesClosed = Math.max(0, Math.min(1, v)); },
    update(state) {
      if (!ctx) return;
      tension += ((state.thoughts ?? 0) - tension) * 0.05;
      drowsy += ((state.drowsy ?? 0) - drowsy) * 0.05;
      const baseCut = 260 + drowsy * 9;
      padFilter.frequency.setTargetAtTime(baseCut * (1 - eyesClosed * 0.32), ctx.currentTime, 0.35);
      const s = SCENES[sceneName];
      noiseFilter.frequency.setTargetAtTime(s.noise * (1 - eyesClosed * 0.55), ctx.currentTime, 0.3);

      if (ticking && ctx.currentTime >= nextTick) {
        const loud = (0.022 + Math.min(1, tension / 3) * 0.105) * (1 - eyesClosed * 0.45);
        tone(tickAlt ? 2350 : 1960, { type: 'triangle', a: 0.001, peak: loud, dcy: 0.028, bus: 'amb' });
        tickAlt = !tickAlt; nextTick = ctx.currentTime + 1;
      }
      // Subtle quiet heartbeat pulse while holding Space to close eyes
      if (eyesClosed > 0.25 && ctx.currentTime >= nextPulse) {
        const amp = 0.08 * eyesClosed;
        tone(64, { type: 'sine', a: 0.015, peak: amp, dcy: 0.14, to: 44, bus: 'amb' });
        tone(58, { type: 'sine', a: 0.015, peak: amp * 0.65, dcy: 0.16, to: 40, bus: 'amb', at: 0.22 });
        nextPulse = ctx.currentTime + (1.08 - Math.min(0.25, tension * 0.06));
      }
    },
    sfx: {
      spawn() { tone(520 + Math.random() * 180, { peak: 0.036, a: 0.08, dcy: 0.42, to: 880 }); },
      pop(i = 0) {
        const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
        const f = notes[i % notes.length];
        tone(f, { type: 'triangle', peak: 0.18, dcy: 0.18, to: f * 1.5 });
        hiss(0.055, 3200, 0.06);
      },
      quiet() { [523.3, 659.3, 784, 987.8].forEach((f, i) => tone(f, { type: 'triangle', peak: 0.055, a: 0.04, dcy: 1.6, at: i * 0.08, bus: 'music' })); },
      reveal() { tone(220, { type: 'triangle', peak: 0.12, a: 0.25, dcy: 1.2, to: 196 }); tone(330, { type: 'triangle', peak: 0.06, a: 0.3, dcy: 1.0 }); },
      step(soft) { hiss(0.07, soft ? 360 : 880, soft ? 0.048 : 0.034, { type: 'lowpass' }); },
      bumpGlass() { tone(130, { peak: 0.45, dcy: 0.35, to: 70 }); tone(1900, { peak: 0.075, dcy: 0.6, type: 'triangle' }); tone(2870, { peak: 0.045, dcy: 0.5 }); },
      bumpSoft() { tone(95, { peak: 0.45, dcy: 0.25, to: 55 }); hiss(0.18, 300, 0.11, { type: 'lowpass' }); },
      climb() { hiss(0.35, 500, 0.085, { type: 'lowpass' }); tone(180, { peak: 0.08, a: 0.1, dcy: 0.3, to: 240 }); },
      brace() { hiss(0.2, 1400, 0.03); },
      drink() { for (let i = 0; i < 3; i++) { tone(300, { peak: 0.11, a: 0.01, dcy: 0.12, to: 180, at: 0.35 + i * 0.32 }); hiss(0.1, 700, 0.04, { at: 0.35 + i * 0.32 }); } },
      door() { hiss(0.8, 240, 0.08, { type: 'lowpass' }); tone(90, { peak: 0.1, a: 0.3, dcy: 0.8, to: 120 }); },
      flush() { hiss(1.6, 700, 0.12, { type: 'lowpass' }); hiss(1.2, 1800, 0.04, { at: 0.2 }); tone(140, { peak: 0.06, a: 0.3, dcy: 1.2, to: 90 }); },
      creak() { tone(210 + Math.random() * 40, { type: 'sawtooth', peak: 0.022, a: 0.15, dcy: 0.5, to: 160 }); },
      bumpDoor() { tone(110, { peak: 0.42, dcy: 0.3, to: 60 }); hiss(0.12, 900, 0.1); },
      slip() { tone(520, { type: 'triangle', peak: 0.12, a: 0.01, dcy: 0.9, to: 90 }); hiss(0.6, 600, 0.06); },
      duck() { hiss(0.25, 450, 0.06, { type: 'lowpass' }); },
      bumpHead() { tone(160, { peak: 0.42, dcy: 0.2, to: 80 }); tone(1300, { type: 'triangle', peak: 0.05, dcy: 0.3 }); },
      pill() { for (let i = 0; i < 4; i++) hiss(0.04, 3200, 0.055, { at: i * 0.07 }); this.drink(); },
      panel() { tone(196, { type: 'triangle', peak: 0.05, a: 0.6, dcy: 1.4, to: 247, bus: 'music' }); hiss(1.6, 2400, 0.012, { type: 'highpass' }); },
      through() { [587.3, 784].forEach((f, i) => tone(f, { type: 'triangle', peak: 0.075, a: 0.01, dcy: 0.8, at: i * 0.06 })); },
      press() { tone(82, { peak: 0.48, a: 0.02, dcy: 0.5, to: 55 }); tone(277, { type: 'triangle', peak: 0.06, dcy: 0.4, to: 262 }); },
      select() { tone(784, { peak: 0.048, dcy: 0.09, type: 'triangle' }); },
      wrong() { tone(330, { peak: 0.1, dcy: 0.18, type: 'triangle', to: 300 }); tone(311, { peak: 0.08, dcy: 0.22, type: 'triangle', at: 0.09 }); },
      match() { [392, 523.3, 659.3, 784].forEach((f, i) => tone(f, { peak: 0.1, a: 0.01, dcy: 1.1, at: i * 0.07, type: 'triangle' })); },
      eyes() { tone(160, { peak: 0.05, a: 0.6, dcy: 0.8, bus: 'music' }); },
      awake() { tone(740, { peak: 0.065, dcy: 0.25, type: 'triangle' }); },
      asleep() { [130.8, 196, 261.6, 329.6, 392, 523.3].forEach((f, i) => tone(f, { type: 'triangle', peak: 0.09, a: 1.2, dcy: 5, at: i * 0.25, bus: 'music' })); },
      dawn() { [196, 246.9, 293.7].forEach((f, i) => tone(f, { type: 'triangle', peak: 0.07, a: 1.5, dcy: 4, at: i * 0.4, bus: 'music' })); hiss(3, 4000, 0.02, { type: 'highpass' }); },
    },
  };
}
