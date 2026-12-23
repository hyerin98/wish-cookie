// 소리: 파일 없이 Web Audio로 직접 합성해요 (가볍게)
// - BGM: 오르골(뮤직박스) 느낌의 잔잔한 크리스마스풍 자작 멜로디 + 아주 옅은 썰매 방울
// - 효과음: 캐릭터 말소리(뽀로롱), 아이싱 짜는 소리, 오븐 띵, 쿠키 톡, 버튼 톡
// 브라우저 정책상 첫 터치 뒤에 시작해요. 오른쪽 위 스피커 버튼으로 끄고 켤 수 있어요.

let ctx = null, master = null, musicBus = null, sfxBus = null, started = false;
let muted = localStorage.getItem('wc-mute') === '1';
let duck = 1; // 후~ 불기(마이크) 중엔 음악을 거의 꺼서 마이크가 음악을 바람으로 착각하지 않게

function init() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = muted ? 0 : 1; master.connect(ctx.destination);
  // 오르골 잔향: 짧은 노이즈 임펄스로 만든 작은 방 울림
  const rev = ctx.createConvolver(); rev.buffer = impulse(1.6);
  const revGain = ctx.createGain(); revGain.gain.value = 0.28; rev.connect(revGain).connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = 0.16; musicBus.connect(master); musicBus.connect(rev);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.32; sfxBus.connect(master); sfxBus.connect(rev);
  return ctx;
}
function impulse(sec) {
  const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; }
  return b;
}
let noiseBuf = null;
function noise() {
  if (noiseBuf) return noiseBuf;
  const n = ctx.sampleRate, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
  return (noiseBuf = b);
}
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

// 오르골 음 하나: 사인 + 2배·약간 어긋난 배음, 빠른 어택에 긴 감쇠
function bell(t, midi, vel = 1, out = musicBus, len = 1.6) {
  const f = hz(midi), g = ctx.createGain();
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5 * vel, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0008, t + len);
  g.connect(out);
  [[1, 1], [2.0, 0.28], [3.01, 0.08]].forEach(([r, a]) => {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * r;
    const og = ctx.createGain(); og.gain.value = a; o.connect(og).connect(g);
    o.start(t); o.stop(t + len + 0.05);
  });
}
// 썰매 방울: 아주 짧은 고음 노이즈 반짝
function jingle(t, vel = 0.25) {
  const s = ctx.createBufferSource(); s.buffer = noise();
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 7200; bp.Q.value = 6;
  const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.003); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  s.connect(bp).connect(g).connect(musicBus); s.start(t, Math.random() * 0.5, 0.2);
}

// ---------- BGM: 3/4박 왈츠, 8마디 루프 (C장조, 자작) ----------
// 화음 진행: C – Am – F – G – C – Em – F·G – C
const BAR = 3, BEAT = 0.5; // 120bpm 3/4 → 한 마디 1.5초, 루프 12초
const CH = [[48, 55, 64], [45, 52, 60], [41, 48, 57], [43, 50, 59], [48, 55, 64], [40, 47, 55], [41, 48, 57], [48, 55, 64]];
// 멜로디: [마디, 박(0~2, 0.5 단위 허용), midi, 길이감]
const MEL = [
  [0, 0, 76], [0, 1, 79], [0, 2, 76],
  [1, 0, 72], [1, 1.5, 74], [1, 2, 76],
  [2, 0, 77], [2, 1, 76], [2, 2, 74],
  [3, 0, 71], [3, 1, 74], [3, 2, 79],
  [4, 0, 76], [4, 1, 79], [4, 2, 84],
  [5, 0, 83], [5, 1, 79], [5, 2, 76],
  [6, 0, 77], [6, 1, 76], [6, 2, 74], [6, 2.5, 71],
  [7, 0, 72]
];
let loopAt = 0, timer = 0;
function schedule() {
  // 0.3초 앞까지 미리 예약 (setInterval 지터와 무관하게 박자 정확)
  while (loopAt < ctx.currentTime + 0.3) {
    const t0 = loopAt;
    CH.forEach((c, bar) => {
      const tb = t0 + bar * BAR * BEAT;
      bell(tb, c[0], 0.5, musicBus, 2.2);                 // 베이스
      bell(tb + BEAT, c[1], 0.22); bell(tb + BEAT * 2, c[2], 0.2); // 왈츠 쿵-짝-짝
    });
    MEL.forEach(([bar, beat, m]) => bell(t0 + (bar * BAR + beat) * BEAT, m, 0.62, musicBus, 1.9));
    // 루프 끝자락에 방울 몇 번
    for (let i = 0; i < 4; i++) jingle(t0 + 7 * BAR * BEAT + i * 0.25, 0.12);
    loopAt += CH.length * BAR * BEAT;
  }
}
function startMusic() {
  if (started || !ctx) return; started = true;
  loopAt = ctx.currentTime + 0.4;
  schedule(); timer = setInterval(schedule, 120);
  applyGain(0.01);
}
function applyGain(ramp = 0.6) {
  if (!ctx) return;
  musicBus.gain.setTargetAtTime(0.16 * duck, ctx.currentTime, ramp);
  master.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.05);
}

// 첫 터치/키 입력 때 오디오 시작
function unlock() {
  if (!init()) return;
  if (ctx.state === 'suspended') ctx.resume();
  startMusic();
}
['pointerdown', 'keydown', 'touchend'].forEach((ev) => addEventListener(ev, unlock, { passive: true }));
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend(); else ctx.resume();
});

export function setMuted(m) { muted = m; localStorage.setItem('wc-mute', m ? '1' : '0'); applyGain(); }
export const isMuted = () => muted;
export function setDuck(d) { if (d === duck) return; duck = d; applyGain(); }

// ---------- 효과음 ----------
let lastInk = 0;
export function sfx(kind, arg = 0) {
  window.__sfxHook?.(kind, arg); // 영상 촬영 도구가 효과음 시점을 기록할 때만 씀
  if (!ctx || muted || ctx.state !== 'running') return;
  const t = ctx.currentTime;
  if (kind === 'talk') {
    // 쿠키 말소리: 짧은 "뽀로롱" 3음. 셰프(0)는 조금 낮게, 목도리(1)는 높게
    const base = arg ? 81 : 76;
    for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle';
      const st = t + i * 0.075, f = hz(base + [0, 4, 2][i] + Math.round(Math.random() * 2));
      o.frequency.setValueAtTime(f, st); o.frequency.exponentialRampToValueAtTime(f * 1.25, st + 0.06);
      g.gain.setValueAtTime(0, st); g.gain.linearRampToValueAtTime(0.22, st + 0.01); g.gain.exponentialRampToValueAtTime(0.001, st + 0.09);
      o.connect(g).connect(sfxBus); o.start(st); o.stop(st + 0.1);
    }
  } else if (kind === 'ink') {
    // 아이싱 짜는 소리: 부드러운 쉬익 (그리는 동안 0.09초마다 한 번만)
    if (t - lastInk < 0.09) return; lastInk = t;
    const s = ctx.createBufferSource(); s.buffer = noise();
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900 + Math.random() * 300; lp.Q.value = 3;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + 0.02); g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    s.connect(lp).connect(g).connect(sfxBus); s.start(t, Math.random() * 0.8, 0.15);
  } else if (kind === 'ding') {
    bell(t, 88, 0.9, sfxBus, 2.4); bell(t + 0.02, 95, 0.3, sfxBus, 1.6);
  } else if (kind === 'crack') {
    // 바삭 톡: 짧은 노이즈 두 번
    [0, 0.05].forEach((d, i) => {
      const s = ctx.createBufferSource(); s.buffer = noise();
      const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = i ? 2400 : 1500; hp.Q.value = 1.2;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.5, t + d); g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.07);
      s.connect(hp).connect(g).connect(sfxBus); s.start(t + d, Math.random() * 0.5, 0.08);
    });
  } else if (kind === 'tap') {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine';
    o.frequency.setValueAtTime(hz(84), t); o.frequency.exponentialRampToValueAtTime(hz(79), t + 0.06);
    g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    o.connect(g).connect(sfxBus); o.start(t); o.stop(t + 0.1);
  } else if (kind === 'sparkle') {
    [88, 91, 95].forEach((m, i) => bell(t + i * 0.07, m, 0.35, sfxBus, 1.2));
  }
}
