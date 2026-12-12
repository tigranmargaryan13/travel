/** Procedural ambience: wind (sky) → waves (sea level) → muffled underwater rumble + bubbles. */
export function createAmbience() {
  const AC = window.AudioContext || (window as any).webkitAudioContext;
  const ctx: AudioContext = new AC();
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);

  const len = ctx.sampleRate * 4;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5 + w * 0.08; }
  const noise = () => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(0, Math.random() * 4); return s; };

  const chain = (type: BiquadFilterType, freq: number, q: number) => {
    const src = noise(); const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = 0; src.connect(f).connect(g).connect(master); return { f, g };
  };
  const wind = chain('bandpass', 700, 0.5);
  const waves = chain('lowpass', 650, 0.7);
  const under = chain('lowpass', 220, 1.2);
  // slow wave swell LFO
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.11;
  const lfoG = ctx.createGain(); lfoG.gain.value = 0.35;
  const wavesSwell = ctx.createGain(); wavesSwell.gain.value = 0.6;
  lfo.connect(lfoG).connect(wavesSwell.gain); lfo.start();
  waves.g.disconnect(); waves.g.connect(wavesSwell).connect(master);
  // wind gusts
  const lfo2 = ctx.createOscillator(); lfo2.frequency.value = 0.07;
  const lfo2G = ctx.createGain(); lfo2G.gain.value = 250;
  lfo2.connect(lfo2G).connect(wind.f.frequency); lfo2.start();

  let underMix = 0;
  const bubbleTimer = setInterval(() => {
    if (underMix < 0.2 || ctx.state !== 'running' || Math.random() > 0.55) return;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    const t = ctx.currentTime; const f0 = 300 + Math.random() * 500;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * 2.4, t + 0.08);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.05 * underMix, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    o.connect(g).connect(master); o.start(t); o.stop(t + 0.12);
  }, 260);

  const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  let on = false;
  return {
    get on() { return on; },
    async toggle() {
      on = !on;
      if (ctx.state === 'suspended') await ctx.resume();
      master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.4);
      return on;
    },
    update(alt: number) {
      const w = sm(20, 500, alt) * 0.55;
      const v = (alt >= 0 ? 1 - sm(15, 180, alt) : 1 - sm(-0.5, 0, -alt)) * 0.7;
      underMix = alt < 0 ? 1 : 0;
      const t = ctx.currentTime;
      wind.g.gain.setTargetAtTime(w, t, 0.3);
      waves.g.gain.setTargetAtTime(v, t, 0.3);
      under.g.gain.setTargetAtTime(underMix * (0.9 - Math.min(0.4, -alt * 0.01)), t, 0.3);
    },
    dispose() { clearInterval(bubbleTimer); ctx.close(); },
  };
}
