// Synthesised office sounds (no audio files to download). The context starts on the first user gesture.
let ctx = null, noise = null, enabled = true;
export function setSound(on) { enabled = on; }
export function unlock() {
  if (ctx) { ctx.resume(); return; }
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  noise = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
function burst({ dur, freq, q = 1, gain = 0.3, type = "bandpass", at = 0 }) {
  const t = ctx.currentTime + at, src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = noise; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(ctx.destination); src.start(t); src.stop(t + dur + 0.02);
}
function tone(freq, dur, gain, at = 0, type = "sine") {
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
}
export const sfx = {
  key() { if (!ctx || !enabled) return; burst({ dur: 0.035, freq: 2400 + Math.random() * 900, q: 2, gain: 0.35 }); burst({ dur: 0.05, freq: 180, q: 1, gain: 0.25, type: "lowpass", at: 0.012 }); },
  ding() { if (!ctx || !enabled) return; tone(2637, 1.1, 0.08); tone(5274, 0.6, 0.03); },
  ret() { if (!ctx || !enabled) return; burst({ dur: 0.28, freq: 900, q: 0.7, gain: 0.12 }); burst({ dur: 0.06, freq: 300, gain: 0.3, type: "lowpass", at: 0.26 }); },
  stamp() { if (!ctx || !enabled) return; tone(80, 0.18, 0.5); burst({ dur: 0.09, freq: 500, q: 0.8, gain: 0.5, type: "lowpass" }); },
};
