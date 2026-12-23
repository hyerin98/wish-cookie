// 효과음만 있는 오디오 트랙 만들기 (BGM 없음). src/fx/audio.js의 효과음을 그대로 오프라인 합성해요.
// node sfx-track.mjs events.json out.wav [초]
// events.json: [{ "t": 초, "kind": "talk|ink|ding|crack|tap|sparkle", "arg": 0 }, ...]
import fs from 'fs';
const [, , evFile = 'sfx-events.json', out = 'sfx.wav', durArg] = process.argv;
const ev = JSON.parse(fs.readFileSync(evFile, 'utf8'));
const SR = 44100;
const dur = +durArg || Math.max(...ev.map((e) => e.t)) + 2;
const N = Math.ceil(dur * SR);
const dry = new Float32Array(N);
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const noise = () => rnd() * 2 - 1;

function bell(t, midi, vel, len) {
  const i0 = Math.floor(t * SR), n = Math.floor(len * SR), f = hz(midi);
  for (let i = 0; i < n && i0 + i < N; i++) {
    const tt = i / SR, env = Math.min(tt / 0.004, 1) * Math.exp(-tt * Math.log(600) / len);
    const s = Math.sin(2 * Math.PI * f * tt) + 0.28 * Math.sin(2 * Math.PI * 2 * f * tt) + 0.08 * Math.sin(2 * Math.PI * 3.01 * f * tt);
    dry[i0 + i] += 0.5 * vel * env * s;
  }
}
// 2차 필터 (RBJ biquad)
function biquad(type, f0, Q) {
  const w = 2 * Math.PI * f0 / SR, a = Math.sin(w) / (2 * Q), c = Math.cos(w);
  let b0, b1, b2; const a0 = 1 + a, a1 = -2 * c, a2 = 1 - a;
  if (type === 'lowpass') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; } else { b0 = a; b1 = 0; b2 = -a; }
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => { const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
}
function noiseHit(t, type, f0, Q, len, envFn) {
  const fl = biquad(type, f0, Q), i0 = Math.floor(t * SR), n = Math.floor(len * SR);
  for (let i = 0; i < n && i0 + i < N; i++) dry[i0 + i] += fl(noise()) * envFn(i / SR);
}
function blip(t, f, len, vel, type = 'triangle') {
  const i0 = Math.floor(t * SR), n = Math.floor(len * SR); let ph = 0;
  for (let i = 0; i < n && i0 + i < N; i++) {
    const tt = i / SR, ff = f * Math.pow(1.25, Math.min(1, tt / 0.06));
    ph += ff / SR; const x = ph % 1;
    const s = type === 'triangle' ? 4 * Math.abs(x - 0.5) - 1 : Math.sin(2 * Math.PI * ph);
    const env = Math.min(tt / 0.01, 1) * Math.exp(-tt * 55);
    dry[i0 + i] += vel * env * s;
  }
}

let lastInk = -1;
for (const e of ev) {
  const t = e.t;
  if (e.kind === 'talk') {
    const base = e.arg ? 81 : 76;
    [0, 4, 2].forEach((d, i) => blip(t + i * 0.075, hz(base + d + Math.round(rnd() * 2)), 0.1, 0.22));
  } else if (e.kind === 'ink') {
    if (t - lastInk < 0.09) continue; lastInk = t;
    noiseHit(t, 'lowpass', 900 + rnd() * 300, 3, 0.15, (tt) => Math.min(tt / 0.02, 1) * 0.16 * Math.exp(-Math.max(0, tt - 0.02) * 40));
  } else if (e.kind === 'ding') {
    bell(t, 88, 0.9, 2.4); bell(t + 0.02, 95, 0.3, 1.6);
  } else if (e.kind === 'crack') {
    noiseHit(t, 'bandpass', 1500, 1.2, 0.08, (tt) => 0.5 * Math.exp(-tt * 60) * 3);
    noiseHit(t + 0.05, 'bandpass', 2400, 1.2, 0.08, (tt) => 0.5 * Math.exp(-tt * 60) * 3);
  } else if (e.kind === 'tap') {
    blip(t, hz(84), 0.1, 0.12, 'sine');
  } else if (e.kind === 'sparkle') {
    [88, 91, 95].forEach((m, i) => bell(t + i * 0.07, m, 0.35, 1.2));
  }
}
// 작은 방 울림 (짧은 감쇠 노이즈 임펄스, FFT 없이 듬성듬성 탭으로 근사)
const wet = new Float32Array(N), taps = [];
for (let k = 0; k < 220; k++) { const d = Math.floor((0.008 + rnd() * 1.2) * SR); taps.push([d, noise() * Math.pow(1 - d / (1.25 * SR), 3) * 0.06]); }
for (const [d, g] of taps) for (let i = d; i < N; i++) wet[i] += dry[i - d] * g;
const mix = new Float32Array(N); let peak = 1e-6;
for (let i = 0; i < N; i++) { mix[i] = dry[i] * 0.32 + wet[i] * 0.32 * 0.28; peak = Math.max(peak, Math.abs(mix[i])); }
const g = 0.75 / peak; // 효과음만 있으니 또렷하게 들리도록 정규화
const buf = Buffer.alloc(44 + N * 2);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 2, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
buf.write('data', 36); buf.writeUInt32LE(N * 2, 40);
for (let i = 0; i < N; i++) buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(mix[i] * g * 32767))), 44 + i * 2);
fs.writeFileSync(out, buf);
console.log('sfx track', out, dur.toFixed(2) + 's', ev.length, 'events, gain', g.toFixed(2));
