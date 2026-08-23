// All sound in Study Outside is synthesized at runtime with the Web Audio
// API — no bundled sound files, so nothing to license or download.

function makeNoiseBuffer(ctx, seconds, kind) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  if (kind === 'white') {
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  } else if (kind === 'pink') {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      b6 = white * 0.115926;
      data[i] = pink * 0.11;
    }
  } else if (kind === 'brown') {
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    }
  }
  return buffer;
}

class SoundscapeVoice {
  constructor(ctx, output) {
    this.ctx = ctx;
    this.output = output;
    this.nodes = [];
    this.timers = [];
  }
  track(node) {
    this.nodes.push(node);
    return node;
  }
  after(ms, fn) {
    const id = setTimeout(fn, ms);
    this.timers.push(id);
    return id;
  }
  loopSource(kind, seconds = 4) {
    const buffer = makeNoiseBuffer(this.ctx, seconds, kind);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.start();
    return this.track(src);
  }
  gain(value) {
    const g = this.ctx.createGain();
    g.gain.value = value;
    return this.track(g);
  }
  filter(type, freq, q) {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    if (q != null) f.Q.value = q;
    return this.track(f);
  }
  lfo(freq, min, max, targetParam) {
    const osc = this.ctx.createOscillator();
    osc.frequency.value = freq;
    const depth = this.gain((max - min) / 2);
    osc.connect(depth);
    depth.connect(targetParam);
    targetParam.value = (max + min) / 2;
    osc.start();
    return this.track(osc);
  }
  // Filtered-noise modulator summed onto an AudioParam for natural,
  // non-repeating flutter (used for rain patter, leaf rustle, etc.)
  noiseModulate(targetParam, { base, depth, rate }) {
    const noiseSrc = this.loopSource('white', 3);
    const lp = this.filter('lowpass', rate, 0.7);
    const scale = this.gain(depth);
    noiseSrc.connect(lp);
    lp.connect(scale);
    scale.connect(targetParam);
    targetParam.value = base;
  }
  connectChain(chain) {
    for (let i = 0; i < chain.length - 1; i++) chain[i].connect(chain[i + 1]);
    chain[chain.length - 1].connect(this.output);
  }
  stop() {
    this.timers.forEach(clearTimeout);
    this.nodes.forEach((n) => {
      try {
        if (n.stop) n.stop();
        n.disconnect();
      } catch {
        /* already stopped */
      }
    });
  }
}

const SOUNDSCAPES = {
  stream(ctx, output) {
    const v = new SoundscapeVoice(ctx, output);
    const noise = v.loopSource('brown');
    const band = v.filter('bandpass', 700, 0.8);
    const g = v.gain(0.8);
    v.connectChain([noise, band, g]);
    v.lfo(0.13, 500, 950, band.frequency);

    const scheduleBubble = () => {
      const src = v.loopSource('white', 0.3);
      const hp = v.filter('highpass', 2500 + Math.random() * 1500);
      const env = v.gain(0);
      src.connect(hp);
      hp.connect(env);
      env.connect(output);
      const t = ctx.currentTime;
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(0.15, t + 0.02);
      env.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      v.after(400, () => { src.stop(); src.disconnect(); hp.disconnect(); env.disconnect(); });
      v.after(300 + Math.random() * 900, scheduleBubble);
    };
    scheduleBubble();

    const scheduleChirp = () => {
      if (Math.random() < 0.6) {
        const osc = ctx.createOscillator();
        const env = v.gain(0);
        osc.type = 'sine';
        osc.connect(env);
        env.connect(output);
        const startFreq = 2800 + Math.random() * 1200;
        const t = ctx.currentTime;
        osc.frequency.setValueAtTime(startFreq, t);
        osc.frequency.exponentialRampToValueAtTime(startFreq * 0.7, t + 0.15);
        env.gain.setValueAtTime(0, t);
        env.gain.linearRampToValueAtTime(0.05, t + 0.02);
        env.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
        osc.start();
        osc.stop(t + 0.2);
        v.track(osc);
      }
      v.after(3000 + Math.random() * 6000, scheduleChirp);
    };
    scheduleChirp();
    return v;
  },

  crickets(ctx, output) {
    const v = new SoundscapeVoice(ctx, output);
    const noise = v.loopSource('pink');
    const hp = v.filter('highpass', 500);
    const g = v.gain(0.15);
    v.connectChain([noise, hp, g]);

    const scheduleChirpTrain = () => {
      const pulses = 3;
      for (let i = 0; i < pulses; i++) {
        v.after(i * 90, () => {
          const src = v.loopSource('white', 0.15);
          const band = v.filter('bandpass', 4200, 8);
          const env = v.gain(0);
          src.connect(band);
          band.connect(env);
          env.connect(output);
          const t = ctx.currentTime;
          env.gain.setValueAtTime(0, t);
          env.gain.linearRampToValueAtTime(0.1, t + 0.01);
          env.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
          v.after(150, () => { src.stop(); src.disconnect(); band.disconnect(); env.disconnect(); });
        });
      }
      v.after(1200 + Math.random() * 1500, scheduleChirpTrain);
    };
    scheduleChirpTrain();
    return v;
  },

  wind_leaves(ctx, output) {
    const v = new SoundscapeVoice(ctx, output);
    const noise = v.loopSource('pink');
    const band = v.filter('bandpass', 1000, 0.5);
    const g = v.gain(0.55);
    v.connectChain([noise, band, g]);
    v.lfo(0.08, 350, 1700, band.frequency);

    const rustle = v.loopSource('pink');
    const hp = v.filter('highpass', 3200);
    const rg = v.gain(0.25);
    rustle.connect(hp);
    hp.connect(rg);
    rg.connect(output);
    v.noiseModulate(rg.gain, { base: 0.15, depth: 0.15, rate: 3 });
    return v;
  },

  soft_wind(ctx, output) {
    const v = new SoundscapeVoice(ctx, output);
    const noise = v.loopSource('brown');
    const lp = v.filter('lowpass', 500);
    const g = v.gain(0.6);
    v.connectChain([noise, lp, g]);
    v.lfo(0.05, 0.4, 0.75, g.gain);
    return v;
  },

  fog_drone(ctx, output) {
    const v = new SoundscapeVoice(ctx, output);
    const noise = v.loopSource('brown');
    const lp = v.filter('lowpass', 220);
    const g = v.gain(0.5);
    v.connectChain([noise, lp, g]);

    const drone = ctx.createOscillator();
    drone.type = 'sine';
    drone.frequency.value = 65;
    const dg = v.gain(0);
    drone.connect(dg);
    dg.connect(output);
    drone.start();
    v.track(drone);
    v.lfo(0.04, 0.02, 0.06, dg.gain);
    return v;
  },

  light_rain(ctx, output) {
    const v = new SoundscapeVoice(ctx, output);
    const noise = v.loopSource('white');
    const hp = v.filter('highpass', 2200);
    const g = v.gain(0);
    v.connectChain([noise, hp, g]);
    v.noiseModulate(g.gain, { base: 0.18, depth: 0.08, rate: 6 });
    return v;
  },

  rain(ctx, output) {
    const v = new SoundscapeVoice(ctx, output);
    const noise = v.loopSource('white');
    const band = v.filter('bandpass', 1800, 0.6);
    const g = v.gain(0);
    v.connectChain([noise, band, g]);
    v.noiseModulate(g.gain, { base: 0.4, depth: 0.12, rate: 8 });

    const low = v.loopSource('brown');
    const lp = v.filter('lowpass', 400);
    const lg = v.gain(0.2);
    v.connectChain([low, lp, lg]);
    return v;
  },

  snow_hush(ctx, output) {
    const v = new SoundscapeVoice(ctx, output);
    const noise = v.loopSource('white');
    const lp = v.filter('lowpass', 280);
    const g = v.gain(0.25);
    v.connectChain([noise, lp, g]);
    v.lfo(0.03, 0.18, 0.3, g.gain);
    return v;
  },

  thunder(ctx, output) {
    const v = SOUNDSCAPES.rain(ctx, output);

    const scheduleRumble = () => {
      const src = v.loopSource('brown', 4);
      const lp = v.filter('lowpass', 130);
      const env = v.gain(0);
      src.connect(lp);
      lp.connect(env);
      env.connect(output);
      const t = ctx.currentTime;
      const dur = 3 + Math.random() * 2;
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(0.35, t + 1.2);
      env.gain.exponentialRampToValueAtTime(0.001, t + dur);
      v.after(dur * 1000 + 100, () => { src.stop(); src.disconnect(); lp.disconnect(); env.disconnect(); });
      v.after(15000 + Math.random() * 25000, scheduleRumble);
    };
    v.after(4000, scheduleRumble);
    return v;
  },
};

function ringBellPartial(ctx, output, freq, amp, duration, delay = 0) {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = freq;
  const env = ctx.createGain();
  osc.connect(env);
  env.connect(output);
  const t = ctx.currentTime + delay;
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(amp, t + 0.01);
  env.gain.exponentialRampToValueAtTime(0.0005, t + duration);
  osc.start(t);
  osc.stop(t + duration + 0.1);
}

function strikeTransient(ctx, output, delay = 0) {
  const bufferSeconds = 0.08;
  const buffer = makeNoiseBuffer(ctx, bufferSeconds, 'white');
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1800;
  const env = ctx.createGain();
  src.connect(bp);
  bp.connect(env);
  env.connect(output);
  const t = ctx.currentTime + delay;
  env.gain.setValueAtTime(0.2, t);
  env.gain.exponentialRampToValueAtTime(0.001, t + bufferSeconds);
  src.start(t);
}

const BELL_PARTIALS = [1, 1.99, 2.43, 2.89, 3.36, 4.07, 5.12];

function ringBell(ctx, output, baseFreq, { volume = 1, duration = 5, delay = 0, partials = BELL_PARTIALS } = {}) {
  strikeTransient(ctx, output, delay);
  partials.forEach((ratio, i) => {
    const amp = (volume * 0.5) / (i + 1.3);
    ringBellPartial(ctx, output, baseFreq * ratio, amp, duration * (1 - i * 0.08), delay);
  });
}

const CHIMES = {
  church_bells(ctx, output, volume) {
    const peal = [261.63, 220.0, 196.0];
    peal.forEach((freq, i) => ringBell(ctx, output, freq, { volume, duration: 5.5, delay: i * 0.85 }));
  },
  temple_bell(ctx, output, volume) {
    ringBell(ctx, output, 233, { volume: volume * 0.9, duration: 7.5, partials: [1, 2.76, 5.4] });
  },
  wind_chime(ctx, output, volume) {
    const scale = [523, 587, 659, 784, 880, 988, 1175];
    const count = 4 + Math.floor(Math.random() * 3);
    for (let i = 0; i < count; i++) {
      const freq = scale[Math.floor(Math.random() * scale.length)];
      ringBell(ctx, output, freq, {
        volume: volume * 0.55,
        duration: 1.3,
        delay: i * (0.12 + Math.random() * 0.15),
        partials: [1, 2.4],
      });
    }
  },
  soft_ding(ctx, output, volume) {
    ringBell(ctx, output, 660, { volume: volume * 0.8, duration: 1.1, partials: [1, 2] });
  },
  digital_beep(ctx, output, volume) {
    [{ f: 880, t: 0 }, { f: 1046, t: 0.14 }].forEach(({ f, t }) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const env = ctx.createGain();
      osc.connect(env);
      env.connect(output);
      const start = ctx.currentTime + t;
      env.gain.setValueAtTime(0, start);
      env.gain.linearRampToValueAtTime(volume * 0.5, start + 0.01);
      env.gain.setValueAtTime(volume * 0.5, start + 0.1);
      env.gain.exponentialRampToValueAtTime(0.001, start + 0.13);
      osc.frequency.value = f;
      osc.start(start);
      osc.stop(start + 0.15);
    });
  },
};

class AudioEngine {
  constructor() {
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.ambientGain = this.ctx.createGain();
    this.chimeGain = this.ctx.createGain();
    this.ambientGain.connect(this.ctx.destination);
    this.chimeGain.connect(this.ctx.destination);
    this.ambientVolume = 0.5;
    this.muted = false;
    this.currentVoice = null;
    this.currentSoundscapeId = null;
  }

  resume() {
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  setSoundscape(id) {
    this.resume();
    if (id === this.currentSoundscapeId) return;
    if (this.currentVoice) {
      this.currentVoice.stop();
      this.currentVoice = null;
    }
    this.currentSoundscapeId = id;
    if (id && SOUNDSCAPES[id]) {
      this.currentVoice = SOUNDSCAPES[id](this.ctx, this.ambientGain);
    }
  }

  setAmbientVolume(v) {
    this.ambientVolume = v;
    if (!this.muted) this.ambientGain.gain.value = v;
  }

  setMuted(muted) {
    this.muted = muted;
    this.ambientGain.gain.value = muted ? 0 : this.ambientVolume;
  }

  setChimeVolume(v) {
    this.chimeGain.gain.value = v;
  }

  playChime(type) {
    this.resume();
    const fn = CHIMES[type] || CHIMES.church_bells;
    fn(this.ctx, this.chimeGain, 1);
  }

  // Briefly preview a soundscape (for the settings "test" button), then
  // restore whatever was actually meant to be playing.
  previewSoundscape(id, seconds = 6) {
    this.resume();
    const restoreId = this.currentSoundscapeId;
    this.setSoundscape(id);
    setTimeout(() => this.setSoundscape(restoreId), seconds * 1000);
  }
}

window.AudioEngine = AudioEngine;
window.SOUNDSCAPE_IDS = Object.keys(SOUNDSCAPES);
window.CHIME_IDS = Object.keys(CHIMES);
