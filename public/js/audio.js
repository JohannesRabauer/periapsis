// All sound is synthesised here: a breathing star and a small music box.
export function createAudio() {
  let ctx = null, master = null, hums = [], muted = false;
  const scale = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22];
  const note = (n) => 294 * 2 ** (scale[Math.max(0, Math.min(scale.length - 1, n))] / 12);

  function start() {
    const Ctx = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctx) return;
    if (!ctx) {
      try { ctx = new Ctx(); } catch { return; }
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      const limit = ctx.createDynamicsCompressor();
      master.connect(limit).connect(ctx.destination);
      hums = [0, 1].map((i) => {
        const gain = ctx.createGain(), filter = ctx.createBiquadFilter();
        gain.gain.value = 0;
        filter.type = 'lowpass';
        filter.frequency.value = 240;
        for (const detune of [0, 7]) {
          const o = ctx.createOscillator();
          o.type = 'sawtooth';
          o.frequency.value = i ? 73.4 : 55;
          o.detune.value = detune;
          o.connect(filter);
          o.start();
        }
        filter.connect(gain).connect(master);
        return { gain, filter };
      });
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }

  function tone(freq, { at = 0, length = 0.4, volume = 0.2, type = 'triangle', to = freq } = {}) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(to, t + length);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(volume, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + length + 0.02);
  }

  const box = (n, o) => { tone(note(n), o); tone(note(n) * 4, { ...o, volume: (o?.volume ?? 0.2) * 0.15, length: 0.15 }); };

  return {
    start,
    setMuted(value) {
      muted = value;
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.02);
    },
    /** The star breathes in while it pulls. */
    hum(on, player = 0) {
      if (!ctx) return;
      const { gain, filter } = hums[player];
      gain.gain.setTargetAtTime(on ? 0.13 : 0, ctx.currentTime, on ? 0.05 : 0.12);
      filter.frequency.setTargetAtTime(on ? 520 : 180, ctx.currentTime, on ? 0.35 : 0.1);
    },
    quiet() { this.hum(false, 0); this.hum(false, 1); },
    collect(bodies) { box(bodies - 1); box(bodies + 1, { at: 0.08 }); },
    /** The gulp climbs with each moon of a chain. */
    payout(value, chain) { [0, 2, 4].forEach((n, i) => box(n + (chain - 1) * 2, { at: 0.06 + i * 0.07, volume: 0.24 })); tone(90, { length: 0.35, volume: 0.35, type: 'sine', to: 45 }); },
    merge() { box(3); box(5, { at: 0.05 }); },
    swing() { box(6, { volume: 0.12 }); },
    pass() { [3, 5, 7].forEach((n, i) => box(n, { at: i * 0.045, volume: 0.16 })); },
    visit() { box(5, { volume: 0.1 }); box(2, { at: 0.12, volume: 0.1 }); },
    ice() { [9, 7, 8, 5].forEach((n, i) => box(n, { at: i * 0.06, volume: 0.14 })); },
    chill() { tone(900, { length: 0.3, volume: 0.12, to: 300 }); },
    /** Thrown back by a sneeze or by the rim. */
    rescue(reason) {
      if (reason === 'star') { tone(500, { length: 0.16, volume: 0.14, to: 900 }); tone(700, { at: 0.18, length: 0.4, volume: 0.3, type: 'square', to: 110 }); }
      else { tone(120, { length: 0.5, volume: 0.35, type: 'sine', to: 420 }); }
      box(4, { at: 0.35 }); box(6, { at: 0.43 });
    },
    /** A new star: one more note for every moon that came along. */
    nova(moons) {
      tone(70, { length: 0.9, volume: 0.4, type: 'sine', to: 35 });
      for (let i = 0; i < 4 + Math.min(5, moons); i++) box(i + 1, { at: 0.08 + i * 0.065, volume: 0.22 });
    },
    goal() { [0, 4, 7].forEach((n, i) => box(n, { at: 0.1 + i * 0.1, volume: 0.2 })); },
    lost() { tone(330, { length: 0.45, volume: 0.12, to: 150 }); },
    over(win) {
      if (win) [0, 2, 3, 5].forEach((n, i) => box(n + 2, { at: i * 0.11 }));
      else { tone(196, { length: 0.9, volume: 0.25, to: 62 }); tone(147, { at: 0.12, length: 1, volume: 0.2, to: 49 }); }
    },
    eat(kind, player) {
      if (kind === 'thorn') tone(160, { length: 0.4, volume: 0.22, type: 'square', to: 80 });
      else { const n = player ? 3 : 1; box(n); box(n + 2, { at: 0.07 }); if (kind === 'gold') { box(n + 4, { at: 0.14 }); box(n + 6, { at: 0.21 }); } }
    },
    tired(player) { tone(player ? 200 : 165, { length: 0.6, volume: 0.12, type: 'sine', to: 80 }); },
  };
}
