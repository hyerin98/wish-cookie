import * as THREE from 'three/webgpu';
import { color, mix, mx_fractal_noise_float, mx_worley_noise_float, positionLocal, normalLocal, smoothstep, float } from 'three/tsl';
import { $, mesh, cvs, tex, tween, ease, mergeChildren } from '../core/utils.js';
import { scene, camera, canvas, Q } from '../core/renderer.js';
import { reduceMotion } from '../core/env.js';
import { tray } from './tray.js';
import { TABLE_Y } from './kitchen.js';

// ---------------------------------------------------------------
// 미니어처 진저브레드 제빵사 두 명 (전부 코드로 만든 3D)
//  레퍼런스: 아이싱 쿠키(물결 테두리·젤리 단추) + 미니어처 제빵사(앞치마·셰프 모자) + 니트 소품
//  · 쿡(셰프 모자 + 리넨 앞치마 + 나무 스푼)  · 진저(니트 목도리 + 귀마개 + 젤리 단추)
//  · 다리는 실제 이동 거리만큼만 움직여요 (발이 미끄러지지 않게), 옆걸음도 따로
// ---------------------------------------------------------------
const SCALE = 1.15;

// 통통한 쿠키 원반 (슈퍼타원 단면 회전체)
function puffDisc(r, t, seg = Q.lite ? 18 : 32) {
  const pts = [];
  for (let i = 0; i <= 18; i++) {
    const a = -Math.PI / 2 + (i / 18) * Math.PI, c = Math.cos(a), s = Math.sin(a);
    pts.push(new THREE.Vector2(Math.max(0.0001, r * Math.pow(Math.abs(c), 2 / 3.4)), (t / 2) * Math.sign(s) * Math.pow(Math.abs(s), 2 / 3.4)));
  }
  const g = new THREE.LatheGeometry(pts, seg); g.rotateX(Math.PI / 2); return g;
}
// 짤주머니로 짠 아이싱 선 (튜브)
const pipe = (pts, r = 0.009, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), closed, 'centripetal'), Math.max(14, pts.length * (Q.lite ? 2 : 5)), r, Q.lite ? 5 : 7, closed);

// 진저브레드 반죽: 기공 + 구움색(가장자리 진하게) + 설탕 윤기
const ginger = new THREE.MeshStandardNodeMaterial({ roughness: 0.66 });
{
  if(Q.lite) ginger.colorNode = mix(color("#8f3e14"),color("#d78132"),smoothstep(0.1,0.8,normalLocal.z.abs()));
  else {
  const n = mx_fractal_noise_float(positionLocal.mul(30), 3, 2, 0.5).mul(0.5).add(0.5);
  const pit = smoothstep(0.0, 0.16, mx_worley_noise_float(positionLocal.mul(90))).oneMinus();
  const base = mix(color('#b5652a'), color('#d08c48'), n).mul(float(1).sub(pit.mul(0.18)));
  ginger.colorNode = mix(color('#7a3a17'), base, smoothstep(0.1, 0.8, normalLocal.z.abs()));
}
}
const icing = new THREE.MeshStandardMaterial({ color: '#fbf6ec', roughness: 0.34 });
const choco = new THREE.MeshStandardMaterial({ color: '#2a140c', roughness: 0.2 });
const cheekM = new THREE.MeshStandardMaterial({ color: '#ff716b', roughness: 0.7, transparent: true, opacity: 0.95, depthWrite: false });
const berryM = new THREE.MeshStandardMaterial({ color: '#d42538', roughness: 0.25 });
const goldM = new THREE.MeshStandardMaterial({ color: '#d6a84a', roughness: 0.25, metalness: 0.2 });
const linen = new THREE.MeshStandardMaterial({ color: '#f1e6d2', roughness: 0.95, side: THREE.DoubleSide });
const woodM = new THREE.MeshStandardMaterial({ color: '#9b6a3c', roughness: 0.7 });
// 니트 목도리: 버건디 바탕 + 아이보리 줄무늬 + 니트 결
const knitT = (() => {
  const c = cvs(128, 64), g = c.getContext('2d');
  g.fillStyle = '#d42538'; g.fillRect(0, 0, 128, 64);
  g.fillStyle = '#f3e6d0'; for (let x = 0; x < 128; x += 32) g.fillRect(x + 20, 0, 7, 64);
  g.globalAlpha = 0.28; g.strokeStyle = '#2a0b10'; g.lineWidth = 1;
  for (let y = 0; y < 64; y += 4) for (let x = 0; x < 128; x += 4) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 2, y + 3); g.lineTo(x + 4, y); g.stroke(); }
  const t = tex(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1); return t;
})();
const knit = new THREE.MeshStandardMaterial({ map: knitT, roughness: 1 });
const knitRed = new THREE.MeshStandardMaterial({ color: '#d42538', roughness: 1 });

const G = {
  body: puffDisc(0.19, 0.12), head: puffDisc(0.2, 0.13),
  limb: new THREE.CapsuleGeometry(0.06, 0.12, 6, 16),
  eye: new THREE.SphereGeometry(0.031, 16, 12), glint: new THREE.SphereGeometry(0.008, 8, 6), cheek: new THREE.CircleGeometry(0.039, 16),
  btn: new THREE.SphereGeometry(0.027, 16, 12)
};
G.limb.scale(1, 1, 0.62);
G.headPipe = pipe(Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2, r = 0.165 + Math.sin(a * 14) * 0.007; return [Math.cos(a) * r, Math.sin(a) * r, 0.058]; }), 0.0085, true);
G.smile = pipe([[-0.052, -0.035, 0.066], [-0.028, -0.06, 0.068], [0, -0.067, 0.069], [0.028, -0.06, 0.068], [0.052, -0.035, 0.066]], 0.01);
G.brow = pipe([[-0.022, 0, 0], [0, 0.01, 0.002], [0.022, 0, 0]], 0.006);
G.zig = pipe(Array.from({ length: 9 }, (_, i) => [-0.05 + i * 0.0125, (i % 2 ? 0.013 : -0.013), 0.04]), 0.0075);

function makeBaker(kind) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body); root.scale.setScalar(SCALE);
  const b = mesh(G.body, ginger, body, 0, 0.36, 0); b.scale.set(1, 1.15, 1);
  if (kind === 0) {
    // 리넨 앞치마 + 버건디 주머니 + 목끈 + 나무 스푼
    mesh(new THREE.CylinderGeometry(0.15, 0.17, 0.27, 24, 1, true, -Math.PI * 0.42, Math.PI * 0.84), linen, body, 0, 0.31, -0.065).scale.z = 0.95;
    mesh(new THREE.BoxGeometry(0.09, 0.055, 0.012), berryM, body, 0.0, 0.27, 0.11);
    mesh(pipe([[-0.08, 0.43, 0.07], [-0.07, 0.54, 0.03], [0, 0.58, -0.02], [0.07, 0.54, 0.03], [0.08, 0.43, 0.07]], 0.009), linen, body);
    const sp = mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.14, 8), woodM, body, 0.035, 0.32, 0.115, false); sp.rotation.z = -0.25;
    mesh(new THREE.SphereGeometry(0.02, 10, 8), woodM, sp, 0, 0.075, 0, false).scale.set(1, 1.4, 0.5);
  } else {
    // 젤리 단추 + 가슴 아이싱 물결
    [[0.46, goldM], [0.37, berryM], [0.28, goldM]].forEach(([y, m]) => { mesh(G.btn, m, body, 0, y, 0.062).scale.z = 0.6; });
    mesh(pipe(Array.from({ length: 9 }, (_, i) => [-0.12 + i * 0.03, 0.19 + (i % 2 ? 0.012 : -0.012), 0.058]), 0.008), icing, body);
  }
  const head = new THREE.Group(); head.scale.setScalar(1.14); head.position.y = 0.69; body.add(head);
  mesh(G.head, ginger, head);
  mesh(G.headPipe, icing, head, 0, 0, 0, false);
  const eyes = [-1, 1].map((s) => {
    const e = new THREE.Group(); e.position.set(s * 0.066, 0.025, 0.064); head.add(e);
    mesh(G.eye, choco, e, 0, 0, 0, false).scale.z = 0.5;
    mesh(G.glint, icing, e, 0.008, 0.009, 0.012, false);
    return e;
  });
  [-1, 1].forEach((s) => { const br = mesh(G.brow, choco, head, s * 0.068, 0.075, 0.066, false); br.rotation.z = s * -0.12; });
  mesh(G.smile, choco, head, 0, 0, 0, false);
  [-1, 1].forEach((s) => { mesh(G.cheek, cheekM, head, s * 0.112, -0.032, 0.0675, false); });
  if (kind === 0) { // 셰프 모자: 버건디 띠 + 주름진 버섯 모양
    const hat = new THREE.Group();
    const leaf = new THREE.MeshStandardMaterial({color:'#0d6b46'});
    for(const s of [-1,1]){
      const sprig=mesh(new THREE.SphereGeometry(.036,10,6),leaf,hat,.068+s*.04,.062,.119,false);
      sprig.scale.set(.6,1.55,.45); sprig.rotation.z=-s*.9;
    }
    mesh(G.btn,berryM,hat,.065,.042,.14,false);
    mesh(G.btn,berryM,hat,.103,.029,.132,false); hat.position.set(0, 0.165, -0.012); hat.rotation.z = -0.1; head.add(hat);
    mesh(new THREE.CylinderGeometry(0.125, 0.13, 0.08, 28), linen, hat, 0, 0.02, 0);
    mesh(new THREE.TorusGeometry(0.128, 0.012, 8, 28), berryM, hat, 0, 0.0, 0).rotation.x = Math.PI / 2;
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; mesh(new THREE.SphereGeometry(0.075, 16, 12), linen, hat, Math.cos(a) * 0.07, 0.13, Math.sin(a) * 0.06); }
    mesh(new THREE.SphereGeometry(0.09, 18, 12), linen, hat, 0, 0.17, 0);
  } else { // 니트 목도리 + 술 달린 꼬리 + 골드 귀마개
    mesh(new THREE.SphereGeometry(.06,12,8),linen,head,0,.22,0,false);
    const sc = mesh(new THREE.TorusGeometry(0.105, 0.042, 12, 28), knit, body, 0, 0.52, 0); sc.rotation.x = Math.PI / 2; sc.scale.set(1.08, 0.8, 1);
    const tail = new THREE.Group(); tail.position.set(0.075, 0.48, 0.07); tail.rotation.z = 0.28; body.add(tail);
    mesh(new THREE.BoxGeometry(0.07, 0.17, 0.028), knit, tail, 0, -0.07, 0);
    for (let i = 0; i < 5; i++) mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.04, 5), knitRed, tail, -0.028 + i * 0.014, -0.17, 0, false);
    mesh(new THREE.TorusGeometry(0.2, 0.012, 8, 30, Math.PI), goldM, head, 0, 0.01, -0.01);
    [-1, 1].forEach((s) => mesh(new THREE.SphereGeometry(0.055, 16, 12), knitRed, head, s * 0.2, 0.0, -0.005));
  }
  const limb = (x, y, arm) => {
    const p = new THREE.Group(); p.position.set(x, y, 0); body.add(p);
    mesh(G.limb, ginger, p, 0, -0.1, 0);
    mesh(G.zig, icing, p, 0, arm ? -0.15 : -0.13, 0, false).scale.set(0.95, 1, 0.9);
    return p;
  };
  const armL = limb(-0.165, 0.46, true), armR = limb(0.165, 0.46, true), legL = limb(-0.08, 0.2, false), legR = limb(0.08, 0.2, false);
  // 같은 재질끼리 한 덩어리로 합쳐서 그리기 호출 수를 줄여요 (움직이는 관절 그룹 단위로)
  root.traverse((o) => { if (o.isGroup || o === root) mergeChildren(o); });
  root.traverse((o) => { if (o.isMesh) o.userData.keepShadow = true; });
  const Z = { walk: 0, wave: 0, push: 0, cheer: 0, talk: 0, brace: 0, lift: 0, crouch: 0, clap: 0, effort: 0 };
  return {
    root, body, head, eyes, armL, armR, legL, legR, kind,
    pose: { ...Z }, goal: { ...Z }, reach: 0.5, // 들기 팔 각도 (0.5=아래 앞, 2.4=머리 위 앞)
    yaw: 0, yawGoal: 0, phase: 0, side: 0, sideK: 0, blinkT: 1 + Math.random() * 3, off: kind * 1.7, hopping: false, bubble: null,
    last: new THREE.Vector3(), seen: false
  };
}

export const bakers = [makeBaker(0), makeBaker(1)];
const [A, B] = bakers;

// ---------- 자리 ----------
const TRAY_SPOT = (b, w = 2.2) => new THREE.Vector3((b.kind ? 1 : -1) * Math.min(1.31, Math.max(1.17, w / 2 + 0.1)), -0.02, -1.29);
// 쟁반을 들 때: 양옆 테두리 바깥 식탁 위 (쟁반 중심보다 조금 앞쪽), 들어 올린 높이
export const CARRY = { x: 2.0, dz: 0.6, y: 0.7 };
// 오븐 앞 식탁 위 (오븐 문이 내려와도 닿지 않는 자리)
const OVEN_SPOT = (b) => new THREE.Vector3((b.kind ? 1 : -1) * CARRY.x, TABLE_Y, -2.15);
const YAW_TRAY = (b) => (b.kind ? -1 : 1) * 0.38;
export const faceTray = (b) => (b.kind ? -1 : 1) * Math.PI / 2;  // 쟁반 쪽(안쪽)을 바라보는 방향

function resetPose(b) { for (const k in b.goal) b.goal[k] = 0; b.reach = 0.5; }
export function placeOnTray(w) {
  bakers.forEach((b) => { tray.add(b.root); b.root.position.copy(TRAY_SPOT(b, w)); b.yaw = b.yawGoal = YAW_TRAY(b); b.root.rotation.y = b.yaw; resetPose(b); b.seen = false; });
}
export function placeAtOven() {
  bakers.forEach((b) => { scene.add(b.root); b.root.position.copy(OVEN_SPOT(b)); b.yaw = b.yawGoal = (b.kind ? -1 : 1) * 0.3; b.root.rotation.y = b.yaw; resetPose(b); b.seen = false; });
}
placeOnTray();

// ---------- 동작 ----------
const _v = new THREE.Vector3(), _s = new THREE.Vector3();
export async function hop(b, target, { ms = 620, h = 0.45, parent = scene, local = null } = {}) {
  b.hopping = true;
  scene.attach(b.root); b.root.getWorldPosition(_s); const s = _s.clone();
  b.goal.crouch = 1; await tween(140, () => {});                    // 웅크렸다가
  await tween(ms, (k) => {
    const e = ease(k); target(_v);
    b.root.position.lerpVectors(s, _v, e); b.root.position.y += Math.sin(k * Math.PI) * h;
    const st = Math.sin(k * Math.PI);
    b.goal.crouch = 0; b.body.scale.set(1 - st * 0.06, 1 + st * 0.1, 1 - st * 0.06);
    b.goal.cheer = 0.5 * st;
  });
  parent.attach(b.root); if (local) b.root.position.copy(local);
  b.body.scale.set(1, 1, 1); b.goal.cheer = 0;
  b.goal.crouch = 0.8; await tween(150, () => {}); b.goal.crouch = 0;  // 착지하며 무릎 굽힘
  b.hopping = false;
}
export async function walkOnTray(b, to, ms = 700) {
  const s = b.root.position.clone();
  b.yawGoal = Math.atan2(to.x - s.x, to.z - s.z);
  await tween(ms, (k) => { b.root.position.lerpVectors(s, to, ease(k)); });
}

// ---------- 말풍선 ----------
const app = $('app');
function bubbleEl(b) {
  if (b.bubble) return b.bubble;
  const el = document.createElement('div'); el.className = 'bub' + (b.kind ? ' r' : ''); el.setAttribute('aria-live', 'polite');
  el.innerHTML = '<span></span>'; app.appendChild(el); b.bubble = el; return el;
}
export function say(b, text, ms = 2600) {
  if (app.dataset.step === 'write' || app.dataset.step === 'letter') return;
  for (const other of bakers) if(other!==b) other.bubble?.classList.remove('on');
  const el = bubbleEl(b);
  el.firstChild.textContent = text;
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
  b.goal.talk = 1; clearTimeout(b.sayT); clearTimeout(b.talkT);
  b.talkT = setTimeout(() => { b.goal.talk = 0; }, Math.min(ms, 1400));
  if (ms > 0) b.sayT = setTimeout(() => el.classList.remove('on'), ms);
}
export function hush() { bakers.forEach((b) => { if (b.bubble) b.bubble.classList.remove('on'); b.goal.talk = 0; clearTimeout(b.sayT); }); }
const timed = (b, key, ms) => { b.goal[key] = 1; clearTimeout(b[key + 'T']); b[key + 'T'] = setTimeout(() => { b.goal[key] = 0; }, ms); };
export const cheer = (b, ms = 900) => timed(b, 'cheer', ms);
export const wave = (b, ms = 1500) => timed(b, 'wave', ms);
export const clap = (b, ms = 700) => timed(b, 'clap', ms);
export function setVisible(v) { bakers.forEach((b) => { b.root.visible = v; if (!v && b.bubble) b.bubble.classList.remove('on'); }); }

const TAP_LINES = [['간지러워!', '반죽 묻었어?', '오늘 셰프는 나야!'], ['헤헤', '목도리 예쁘지?', '같이 굽자!']];
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
export function tapBaker(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  for (const b of bakers) {
    if (!b.root.visible || b.hopping || b.pose.lift > 0.1) continue;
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
const head = new THREE.Vector3(), wp = new THREE.Vector3(), cr = { l: 0, t: 0, w: 1, h: 1 };
const STRIDE = 0.075; // 한 걸음(캐릭터 좌표): 이동한 거리만큼만 다리가 움직여요
const yHeader = y => (-y * .5 + .5) * cr.h < 223;
export function updateBakers(dt, t, wind = 0) {
  const f = 1 - Math.exp(-dt * 9);
  // 캔버스와 말풍선의 부모는 동일한 화면을 채운다.
  if (bakers.some(b=>b.bubble?.classList.contains('on'))) {
    cr.l = cr.t = 0; cr.w = app.clientWidth; cr.h = app.clientHeight;
  }
  for (const b of bakers) {
    const p = b.pose, g = b.goal; g.brace = wind;
    // 실제 이동 → 걸음 (앞뒤/옆 성분 분리)
    b.root.getWorldPosition(wp);
    const dx = wp.x - b.last.x, dz = wp.z - b.last.z; b.last.copy(wp);
    let fw = 0, sd = 0;
    if (b.seen && !b.hopping && Math.hypot(dx, dz) < 0.3) {
      const sy = Math.sin(b.yaw), cy = Math.cos(b.yaw);
      fw = (dx * sy + dz * cy) / SCALE; sd = (dx * cy - dz * sy) / SCALE;
      b.phase += fw / STRIDE * Math.PI;
      b.side += Math.abs(sd) / STRIDE * Math.PI;
    }
    b.seen = true;
    const spd = Math.hypot(fw, sd) / Math.max(dt, 1e-3);
    g.walk = Math.min(1, spd / 0.15);
    if (spd > 0.02) b.sideK += ((Math.abs(sd) > Math.abs(fw) ? 1 : 0) - b.sideK) * f;
    for (const k in p) p[k] += (g[k] - p[k]) * f;
    let dy = b.yawGoal - b.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); b.yaw += dy * f; b.root.rotation.y = b.yaw;
    const m = reduceMotion ? 0.3 : 1, sk = b.sideK;
    const phF = b.phase, phS = b.side;
    const step = Math.abs(Math.sin(phF)) * (1 - sk) + Math.abs(Math.sin(phS)) * sk;
    // 몸: 숨쉬기 + 걸음 들썩임 + 무릎 굽힘 + 힘쓰기 떨림
    if (!b.hopping) b.body.position.y = (Math.sin(t * 3 + b.off) * 0.006 + Math.abs(Math.sin(t * 13)) * 0.022 * p.talk + step * 0.026 * p.walk) * m - p.crouch * 0.075;
    b.body.rotation.z = (Math.sin(t * 1.6 + b.off) * 0.035 * (1 - p.walk) + (Math.sin(phF) * (1 - sk) + Math.sin(phS) * sk) * 0.07 * p.walk) * m
      + Math.sin(t * 13) * 0.05 * p.talk * m + Math.sin(t * 38) * 0.012 * p.effort;
    b.body.rotation.x = -0.24 * p.brace + 0.22 * p.push + 0.12 * p.crouch - 0.06 * p.lift + Math.sin(t * 30) * 0.03 * p.brace;
    b.head.rotation.z = Math.sin(t * 1.1 + b.off) * 0.05 * m + (b.kind ? -0.08 : 0.08) * p.talk - Math.sin(phF) * 0.04 * p.walk * (1 - sk);
    b.head.rotation.x = (b.root.parent === tray ? -0.38 : 0) -0.1 * p.lift + 0.05 * step * p.walk;
    // 팔: 걸을 때 반대로 흔들기 / 만세 / 손 흔들기 / 밀기 / 바람막기 / 손 털기 / 들기(reach 각도)
    const sw = Math.sin(phF) * 0.5 * p.walk * (1 - sk);
    const up = p.cheer * (2.5 + Math.sin(t * 16) * 0.25);
    const lift = p.lift, liftX = -b.reach + Math.sin(t * 40) * 0.03 * p.effort;
    const baseZ = 0.36 * (1 - lift) + 0.12 * lift;
    const cl = p.clap * 0.5 * (1 + Math.sin(t * 24) * 0.45);
    b.armL.rotation.z = -(baseZ + up + p.brace * 0.9) + cl;
    b.armR.rotation.z = baseZ + up + p.wave * (2.25 + Math.sin(t * 11) * 0.4) + p.brace * 0.9 - cl;
    b.armL.rotation.x = (sw - p.push * 1.4 - p.brace * 1.1 - p.clap * 1.2) * (1 - lift) + liftX * lift;
    b.armR.rotation.x = (-sw - p.push * 1.4 - p.brace * 1.1 * (1 - p.wave) - p.clap * 1.2) * (1 - lift) + liftX * lift;
    // 다리: 앞뒤 걸음 / 옆걸음(벌렸다 모으기) / 무릎 굽힘
    const legF = Math.sin(phF) * 0.55 * p.walk * (1 - sk);
    const legS = Math.sin(phS) * 0.3 * p.walk * sk;
    b.legL.rotation.x = legF; b.legR.rotation.x = -legF;
    b.legL.rotation.z = -Math.max(0, legS) - p.crouch * 0.32;
    b.legR.rotation.z = Math.max(0, -legS) + p.crouch * 0.32;
    // 눈 깜빡 (힘쓸 땐 질끈)
    b.blinkT -= dt;
    const bl = b.blinkT < 0.12 ? 0.15 : 1; if (b.blinkT < 0) b.blinkT = 2 + Math.random() * 3.5;
    b.eyes.forEach((e) => { e.scale.y = Math.min(bl, 1 - p.effort * 0.75); });
    // 말풍선
    const el = b.bubble;
    if (el && el.classList.contains('on')) {
      b.head.getWorldPosition(head); head.y += 0.6;
      head.project(camera);
      const vis = !(app.classList.contains('land') && !b.kind && yHeader(head.y)) && b.root.visible && head.z < 1 && Math.abs(head.x) < 1.05 && Math.abs(head.y) < 1.05;
      const x = cr.l + (head.x * 0.5 + 0.5) * cr.w, y = cr.t + (-head.y * 0.5 + 0.5) * cr.h;
      const half = el.offsetWidth / 2, W = cr.w;
      const cx = Math.min(W - 8 - half, Math.max(8 + half, x));
      const cy = Math.max(el.offsetHeight + 6, y);
      el.style.transform = `translate(${(cx - half).toFixed(1)}px, ${(cy - el.offsetHeight).toFixed(1)}px)`;
      el.style.setProperty('--tail', `${(x - cx + half).toFixed(1)}px`);
      el.classList.toggle('off', !vis);
    }
  }
}

let lastW = 2.2;
export function fitTray(w) { lastW = w; bakers.forEach((b) => { if (b.root.parent === tray && !b.hopping) b.root.position.copy(TRAY_SPOT(b, w)); }); }
export function trayTarget(b, w = lastW, local = false) {
  const p = TRAY_SPOT(b, w);
  return local ? p : (v) => v.copy(p).applyMatrix4(tray.matrixWorld);
}
export { A, B, OVEN_SPOT };
