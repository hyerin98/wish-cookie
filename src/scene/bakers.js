import * as THREE from 'three/webgpu';
import { color, mix, mx_fractal_noise_float, positionLocal, normalLocal, smoothstep, vec3 } from 'three/tsl';
import { $, mesh, tween, ease, easeOut } from '../core/utils.js';
import { scene, camera, canvas } from '../core/renderer.js';
import { reduceMotion } from '../core/env.js';
import { tray } from './tray.js';
import { TABLE_Y } from './kitchen.js';

// ---------------------------------------------------------------
// 미니어처 진저브레드 제빵사 두 명 (전부 코드로 만든 3D)
//  · 하나는 하얀 셰프 모자, 하나는 버건디 목도리
//  · 쟁반 뒤쪽 모서리에 서서 말을 걸고, 구울 때는 쟁반을 밀어 오븐에 넣어요
//  · 말풍선은 HTML(귀여운 글꼴)로 머리 위에 따라다녀요
// ---------------------------------------------------------------

// 통통한 쿠키 원반 (슈퍼타원 단면을 돌려 만든 회전체) — 쿠키 본체와 같은 단면 느낌
function puffDisc(r, t, seg = 28) {
  const pts = [];
  for (let i = 0; i <= 16; i++) {
    const a = -Math.PI / 2 + (i / 16) * Math.PI, c = Math.cos(a), s = Math.sin(a);
    pts.push(new THREE.Vector2(Math.max(0.0001, r * Math.pow(Math.abs(c), 2 / 3.2)), (t / 2) * Math.sign(s) * Math.pow(Math.abs(s), 2 / 3.2)));
  }
  const g = new THREE.LatheGeometry(pts, seg); g.rotateX(Math.PI / 2); return g;
}

const ginger = new THREE.MeshStandardNodeMaterial({ roughness: 0.62 });
{
  const n = mx_fractal_noise_float(positionLocal.mul(38), 3, 2, 0.5).mul(0.5).add(0.5);
  const base = mix(color('#b4682f'), color('#cf8c4c'), n);
  // 앞뒤 면은 노릇, 옆면(가장자리)은 더 진한 구움색
  ginger.colorNode = mix(color('#7e3f1b'), base, smoothstep(0.15, 0.85, normalLocal.z.abs()));
}
const icing = new THREE.MeshStandardMaterial({ color: '#fbf6ec', roughness: 0.32 });
const dark = new THREE.MeshStandardMaterial({ color: '#2a1610', roughness: 0.3 });
const cheekM = new THREE.MeshStandardMaterial({ color: '#e59a8e', roughness: 0.6, transparent: true, opacity: 0.85 });
const berryM = new THREE.MeshPhysicalMaterial({ color: '#8e2430', roughness: 0.3, clearcoat: 1 });
const goldM = new THREE.MeshPhysicalMaterial({ color: '#d6a84a', roughness: 0.3, clearcoat: 1 });
const scarfM = new THREE.MeshStandardMaterial({ color: '#8e2430', roughness: 0.85 });

const G = {
  body: puffDisc(0.2, 0.12), head: puffDisc(0.19, 0.13),
  limb: new THREE.CapsuleGeometry(0.058, 0.13, 6, 14),
  eye: new THREE.SphereGeometry(0.024, 14, 10), cheek: new THREE.CircleGeometry(0.03, 18),
  smile: new THREE.TorusGeometry(0.05, 0.011, 8, 20, Math.PI), cuff: new THREE.TorusGeometry(0.052, 0.012, 8, 20),
  btn: new THREE.SphereGeometry(0.026, 14, 10), squig: new THREE.TorusGeometry(0.17, 0.011, 8, 40, Math.PI * 0.9)
};
G.limb.scale(1, 1, 0.62);

function makeBaker(kind) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const b = mesh(G.body, ginger, body, 0, 0.36, 0); b.scale.set(0.95, 1.12, 1);
  // 몸통 단추 (버건디·골드 젤리)
  mesh(G.btn, kind ? goldM : berryM, body, 0, 0.42, 0.065).scale.z = 0.6;
  mesh(G.btn, kind ? berryM : goldM, body, 0, 0.32, 0.065).scale.z = 0.6;
  const head = new THREE.Group(); head.position.y = 0.64; body.add(head);
  mesh(G.head, ginger, head);
  const eyes = [-1, 1].map((s) => { const e = mesh(G.eye, dark, head, s * 0.066, 0.025, 0.062, false); e.scale.z = 0.5; return e; });
  const sm = mesh(G.smile, icing, head, 0, -0.025, 0.066, false); sm.rotation.z = Math.PI; sm.scale.set(1, 0.8, 0.5);
  [-1, 1].forEach((s) => { mesh(G.cheek, cheekM, head, s * 0.115, -0.03, 0.068, false); });
  // 머리 둘레 아이싱 물결
  const sq = mesh(G.squig, icing, head, 0, 0.0, 0.05, false); sq.rotation.z = Math.PI * 0.05; sq.scale.set(1, 1, 0.4);
  if (kind === 0) { // 셰프 모자
    const hat = new THREE.Group(); hat.position.set(0, 0.17, -0.01); hat.rotation.z = -0.12; head.add(hat);
    mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.11, 24), icing, hat, 0, 0.03, 0);
    [[-0.07, 0.13, 0], [0.07, 0.13, 0], [0, 0.16, 0.02], [0, 0.14, -0.05]].forEach(([x, y, z]) => mesh(new THREE.SphereGeometry(0.085, 18, 12), icing, hat, x, y, z));
  } else { // 목도리
    const sc = mesh(new THREE.TorusGeometry(0.11, 0.04, 10, 24), scarfM, body, 0, 0.5, 0); sc.rotation.x = Math.PI / 2; sc.scale.set(1.1, 0.75, 1);
    const tail = mesh(new THREE.BoxGeometry(0.07, 0.16, 0.03), scarfM, body, 0.08, 0.42, 0.075); tail.rotation.z = 0.25;
  }
  const limb = (x, y, arm) => {
    const p = new THREE.Group(); p.position.set(x, y, 0); body.add(p);
    mesh(G.limb, ginger, p, 0, -0.1, 0);
    const c = mesh(G.cuff, icing, p, 0, arm ? -0.14 : -0.12, 0, false); c.rotation.x = Math.PI / 2; c.scale.set(1, 0.62, 1);
    return p;
  };
  const armL = limb(-0.16, 0.46, true), armR = limb(0.16, 0.46, true), legL = limb(-0.085, 0.2, false), legR = limb(0.085, 0.2, false);
  root.traverse((o) => { if (o.isMesh) o.userData.keepShadow = true; });
  return {
    root, body, head, eyes, armL, armR, legL, legR, kind,
    pose: { walk: 0, wave: 0, push: 0, cheer: 0, talk: 0, brace: 0 }, goal: { walk: 0, wave: 0, push: 0, cheer: 0, talk: 0, brace: 0 },
    yaw: 0, yawGoal: 0, phase: Math.random() * 6, blinkT: 1 + Math.random() * 3, off: kind * 1.7, hopping: false, bubble: null
  };
}

export const bakers = [makeBaker(0), makeBaker(1)];
const [A, B] = bakers;

// ---------- 자리 ----------
// 쟁반 위 뒤쪽 모서리 (쿠키를 가리지 않게)
const TRAY_SPOT = (b, w = 2.2) => new THREE.Vector3((b.kind ? 1 : -1) * Math.min(1.48, Math.max(1.3, w / 2 + 0.22)), -0.02, -1.12);
// 오븐 앞 식탁 위 (쟁반이 위로 지나가도 부딪히지 않는 자리)
const OVEN_SPOT = (b) => new THREE.Vector3((b.kind ? 1 : -1) * 2.18, TABLE_Y, -1.75);
const YAW_TRAY = (b) => (b.kind ? -1 : 1) * 0.38;

export function placeOnTray(w) {
  bakers.forEach((b) => { tray.add(b.root); b.root.position.copy(TRAY_SPOT(b, w)); b.root.scale.setScalar(1); b.yaw = b.yawGoal = YAW_TRAY(b); b.root.rotation.y = b.yaw; Object.assign(b.goal, { walk: 0, wave: 0, push: 0, cheer: 0, brace: 0 }); });
}
// 쿠키 크기가 바뀌면 쟁반 위 자리도 살짝 조정
export function fitTray(w) { bakers.forEach((b) => { if (b.root.parent === tray && !b.hopping) b.root.position.copy(TRAY_SPOT(b, w)); }); lastW = w; }
let lastW = 2.2;
// 쟁반 위 자리: local=true면 쟁반 좌표, 아니면 월드 좌표를 채워 주는 함수
export function trayTarget(b, w = lastW, local = false) {
  const p = TRAY_SPOT(b, w);
  return local ? p : (v) => v.copy(p).applyMatrix4(tray.matrixWorld);
}
export { OVEN_SPOT };
export function placeAtOven() {
  bakers.forEach((b) => { scene.add(b.root); b.root.position.copy(OVEN_SPOT(b)); b.yaw = b.yawGoal = (b.kind ? -1 : 1) * 0.25; b.root.rotation.y = b.yaw; });
}
placeOnTray();

// ---------- 동작 ----------
const _v = new THREE.Vector3(), _s = new THREE.Vector3();
// 지금 있는 곳에서 target(월드 좌표를 돌려주는 함수)까지 폴짝 뛰어요. 끝나면 parent에 붙어요
export async function hop(b, target, { ms = 620, h = 0.45, parent = scene, local = null } = {}) {
  b.hopping = true;
  scene.attach(b.root); b.root.getWorldPosition(_s); const s = _s.clone();
  // 웅크렸다가
  await tween(110, (k) => { b.body.scale.set(1 + k * 0.12, 1 - k * 0.18, 1 + k * 0.12); });
  await tween(ms, (k) => {
    const e = ease(k); target(_v);
    b.root.position.lerpVectors(s, _v, e); b.root.position.y += Math.sin(k * Math.PI) * h;
    const st = Math.sin(k * Math.PI);
    b.body.scale.set(1 - st * 0.08, 1 + st * 0.14, 1 - st * 0.08);
    b.goal.cheer = 0.6;
  });
  parent.attach(b.root); if (local) b.root.position.copy(local);
  b.goal.cheer = 0;
  await tween(160, (k) => { const q = Math.sin(k * Math.PI); b.body.scale.set(1 + q * 0.12, 1 - q * 0.16, 1 + q * 0.12); });
  b.body.scale.set(1, 1, 1); b.hopping = false;
}
// 쟁반 위에서 다른 자리로 걸어가요 (쟁반 좌표)
export async function walkOnTray(b, to, ms = 700) {
  const s = b.root.position.clone(); b.goal.walk = 1;
  b.yawGoal = Math.atan2(to.x - s.x, to.z - s.z);
  await tween(ms, (k) => { b.root.position.lerpVectors(s, to, ease(k)); });
  b.goal.walk = 0;
}

// ---------- 말풍선 ----------
const app = $('app');
function bubbleEl(b) {
  if (b.bubble) return b.bubble;
  const el = document.createElement('div'); el.className = 'bub' + (b.kind ? ' r' : ''); el.setAttribute('aria-live', 'polite');
  el.innerHTML = '<span></span>'; app.appendChild(el); b.bubble = el; return el;
}
export function say(b, text, ms = 2600) {
  const el = bubbleEl(b);
  el.firstChild.textContent = text;
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  b.goal.talk = 1; clearTimeout(b.sayT); clearTimeout(b.talkT);
  b.talkT = setTimeout(() => { b.goal.talk = 0; }, Math.min(ms, 1400));
  if (ms > 0) b.sayT = setTimeout(() => el.classList.remove('on'), ms);
}
export function hush() { bakers.forEach((b) => { if (b.bubble) b.bubble.classList.remove('on'); b.goal.talk = 0; clearTimeout(b.sayT); }); }
export function cheer(b, ms = 900) { b.goal.cheer = 1; clearTimeout(b.cheerT); b.cheerT = setTimeout(() => { b.goal.cheer = 0; }, ms); }
export function wave(b, ms = 1500) { b.goal.wave = 1; clearTimeout(b.waveT); b.waveT = setTimeout(() => { b.goal.wave = 0; }, ms); }
export function setVisible(v) { bakers.forEach((b) => { b.root.visible = v; if (!v && b.bubble) b.bubble.classList.remove('on'); }); }

// 캐릭터를 톡 누르면 폴짝 + 한마디
const TAP_LINES = [['간지러워!', '반죽 묻었어?', '나 바삭해 보여?'], ['헤헤', '목도리 예쁘지?', '같이 굽자!']];
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
export function tapBaker(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  for (const b of bakers) {
    if (!b.root.visible || b.hopping) continue;
    if (ray.intersectObject(b.root, true).length) {
      const L = TAP_LINES[b.kind]; say(b, L[(Math.random() * L.length) | 0], 1600);
      const p = b.root.position.clone(), par = b.root.parent;
      hop(b, (v) => v.copy(p).applyMatrix4(par.matrixWorld), { ms: 380, h: 0.22, parent: par, local: p });
      return true;
    }
  }
  return false;
}

// ---------- 매 프레임 ----------
const head = new THREE.Vector3(), cr = { l: 0, t: 0, w: 1, h: 1 }, ar = { l: 0, t: 0 };
export function updateBakers(dt, t, wind = 0) {
  const f = 1 - Math.exp(-dt * 8);
  const r = canvas.getBoundingClientRect(), a = app.getBoundingClientRect();
  cr.l = r.left - a.left; cr.t = r.top - a.top; cr.w = r.width; cr.h = r.height;
  for (const b of bakers) {
    const p = b.pose, g = b.goal; g.brace = wind;
    for (const k in p) p[k] += (g[k] - p[k]) * f;
    // 방향
    let dy = b.yawGoal - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); b.yaw += dy * f; b.root.rotation.y = b.yaw;
    const m = reduceMotion ? 0.3 : 1;
    b.phase += dt * (5 + p.walk * 6);
    // 몸: 숨쉬기 + 말할 때 통통 + 바람 맞으면 뒤로 기울기
    if (!b.hopping) b.body.position.y = (Math.sin(t * 3 + b.off) * 0.008 + Math.abs(Math.sin(t * 13)) * 0.025 * p.talk + Math.abs(Math.sin(b.phase)) * 0.03 * p.walk) * m;
    b.body.rotation.z = Math.sin(t * 1.6 + b.off) * 0.04 * m + Math.sin(t * 13) * 0.05 * p.talk * m;
    b.body.rotation.x = -0.22 * p.brace + 0.18 * p.push + Math.sin(t * 30) * 0.03 * p.brace;
    b.head.rotation.z = Math.sin(t * 1.1 + b.off) * 0.06 * m + (b.kind ? -0.08 : 0.08) * p.talk;
    // 팔: 기본은 살짝 벌림. 흔들기·만세·밀기·바람막기
    const sw = Math.sin(b.phase) * 0.55 * p.walk;
    const up = p.cheer * (2.5 + Math.sin(t * 16) * 0.25);
    b.armL.rotation.z = -(0.38 + up + p.brace * 0.9);
    b.armR.rotation.z = 0.38 + up + p.wave * (2.25 + Math.sin(t * 11) * 0.4) + p.brace * 0.9;
    b.armL.rotation.x = sw - p.push * 1.35 - p.brace * 1.1;
    b.armR.rotation.x = -sw - p.push * 1.35 - p.brace * 1.1 * (1 - p.wave);
    b.legL.rotation.x = Math.sin(b.phase) * 0.6 * p.walk;
    b.legR.rotation.x = -Math.sin(b.phase) * 0.6 * p.walk;
    // 눈 깜빡
    b.blinkT -= dt;
    const bl = b.blinkT < 0.12 ? 0.15 : 1; if (b.blinkT < 0) b.blinkT = 2 + Math.random() * 3.5;
    b.eyes.forEach((e) => { e.scale.y = bl; });
    // 말풍선 위치: 머리 위
    const el = b.bubble;
    if (el && el.classList.contains('on')) {
      b.head.getWorldPosition(head); head.y += 0.36;
      head.project(camera);
      const vis = b.root.visible && head.z < 1 && Math.abs(head.x) < 1.05 && Math.abs(head.y) < 1.05;
      const x = cr.l + (head.x * 0.5 + 0.5) * cr.w, y = cr.t + (-head.y * 0.5 + 0.5) * cr.h;
      const half = el.offsetWidth / 2, W = a.width;
      const cx = Math.min(W - 8 - half, Math.max(8 + half, x));
      el.style.transform = `translate(${(cx - half).toFixed(1)}px, ${(y - el.offsetHeight).toFixed(1)}px)`;
      el.style.setProperty('--tail', `${(x - cx + half).toFixed(1)}px`);
      el.classList.toggle('off', !vis);
    }
  }
}
export { A, B };
