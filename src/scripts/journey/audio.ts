/** Procedural ambience mixed by chapter: wind (sky) → lagoon lapping → surf → evening (soft waves + crickets). No audio files. */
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

  const chain = (type: BiquadFilterType, freq: number, q: number, lfoHz = 0, lfoDepth = 0) => {
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.start(0, Math.random() * 4);
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const swell = ctx.createGain(); swell.gain.value = 1 - lfoDepth;
    if (lfoHz) { const o = ctx.createOscillator(); o.frequency.value = lfoHz; const og = ctx.createGain(); og.gain.value = lfoDepth; o.connect(og).connect(swell.gain); o.start(); }
    const g = ctx.createGain(); g.gain.value = 0;
    src.connect(f).connect(swell).connect(g).connect(master);
    return g;
  };
  const wind = chain('bandpass', 650, 0.5, 0.07, 0.35);
  const lagoon = chain('lowpass', 520, 0.7, 0.18, 0.45);
  const surf = chain('lowpass', 1100, 0.4, 0.09, 0.6);

  let cricketMix = 0;
  const crickets = setInterval(() => {
    if (cricketMix < 0.05 || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    for (let k = 0; k < 3; k++) {
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.frequency.value = 4200 + Math.random() * 600;
      const s = t + k * 0.07 + Math.random() * 0.02;
      g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(0.012 * cricketMix, s + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.045);
      o.connect(g).connect(master); o.start(s); o.stop(s + 0.06);
    }
  }, 380);

  const bell = (x: number, a: number, b: number, c: number, e: number) => {
    const s = (u: number, v: number, w: number) => { const t = Math.min(1, Math.max(0, (w - u) / (v - u))); return t * t * (3 - 2 * t); };
    return s(a, b, x) * (1 - s(c, e, x));
  };
  let on = false;
  return {
    get on() { return on; },
    async toggle() {
      on = !on;
      if (ctx.state === 'suspended') await ctx.resume();
      master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.4);
      return on;
    },
    update(c: number) {
      const t = ctx.currentTime;
      wind.gain.setTargetAtTime(0.5 * (1 - bell(c, 1.3, 1.9, 99, 100)), t, 0.3);
      lagoon.gain.setTargetAtTime(0.55 * bell(c, 1.5, 2.1, 3.6, 4.1) + 0.25 * bell(c, 4.6, 5.1, 99, 100), t, 0.3);
      surf.gain.setTargetAtTime(0.7 * bell(c, 3.5, 4.0, 4.6, 5.1), t, 0.3);
      cricketMix = bell(c, 4.6, 5.2, 99, 100);
    },
    dispose() { clearInterval(crickets); ctx.close(); },
  };
}
