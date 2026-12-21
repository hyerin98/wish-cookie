import * as THREE from 'three/webgpu';
import { color, float, mix, positionLocal, sin, time } from 'three/tsl';
import { mesh, rbox, cvs, tex, softTex, fontTex } from '../core/utils.js';
import { scene } from '../core/renderer.js';
import { U } from '../core/params.js';

// ---------------------------------------------------------------
// 크림색 에나멜 레트로 오븐
//  유약 코팅(클리어코트) 몸체 + 크롬 테두리 + 버건디 다이얼 + 온도계 두 개
//  안쪽: 어두운 에나멜, 아래·위 열선(온도 따라 주황빛), 크롬 랙
// ---------------------------------------------------------------
export const OZ = -7.2, OY = 0.17;
export const OW = 4.6, OD = 4.2, T = 0.24, FLOOR = 0.32, DH = 2.7;
export const RACK = FLOOR + 0.24;            // 쟁반이 오븐 안에서 놓이는 높이 (오븐 기준)
export const TZ = OZ + 0.1;                   // 쟁반이 오븐 안에서 놓이는 z

export const oven = new THREE.Group(); oven.position.set(0, OY, OZ); scene.add(oven);

export const chamber = new THREE.Group();
oven.add(chamber);
const enamel = new THREE.MeshPhysicalMaterial({ emissive:'#04221e',color: '#279581', roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.12 });
const chrome = new THREE.MeshStandardMaterial({ color: '#ffc676', metalness: 0.61, roughness: 0.26, envMapIntensity: 2.6 });
const berry = new THREE.MeshPhysicalMaterial({ color: '#a52336', roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08 });
const innerM = new THREE.MeshStandardNodeMaterial({ roughness: 0.55 });
innerM.colorNode = color('#2a201b');
innerM.emissiveNode = color('#ff6a1f').mul(U.heat.pow(1.5)).mul(0.18);

const H = DH + 0.5;
// 몸체
mesh(rbox(OW, FLOOR, OD, 0.12), enamel, oven, 0, FLOOR / 2, 0);
mesh(rbox(T, H, OD, 0.1), enamel, oven, -OW / 2 + T / 2, FLOOR + H / 2, 0);
mesh(rbox(T, H, OD, 0.1), enamel, oven, OW / 2 - T / 2, FLOOR + H / 2, 0);
mesh(rbox(OW, H, T, 0.1), enamel, oven, 0, FLOOR + H / 2, -OD / 2 + T / 2);
mesh(rbox(OW + 0.06, 0.95, OD + 0.06, 0.26, 6), enamel, oven, 0, FLOOR + DH + 0.47, 0);
// 크롬 띠 (상판과 몸체 사이, 바닥 둘레)
mesh(rbox(OW + 0.1, 0.06, OD + 0.1, 0.03), chrome, oven, 0, FLOOR + DH, 0);
mesh(rbox(OW + 0.08, 0.05, OD + 0.08, 0.025), chrome, oven, 0, 0.03, 0);
// 안쪽 벽
const inW = OW - 2 * T;
mesh(new THREE.PlaneGeometry(inW, DH), innerM, chamber, 0, FLOOR + DH / 2, -OD / 2 + T + 0.01);
const flr = mesh(new THREE.PlaneGeometry(inW, OD - T), innerM, chamber, 0, FLOOR + 0.005, T / 2); flr.rotation.x = -Math.PI / 2;
const ceil = mesh(new THREE.PlaneGeometry(inW, OD - T), innerM, chamber, 0, FLOOR + DH - 0.005, T / 2); ceil.rotation.x = Math.PI / 2;
for (const s of [-1, 1]) { const w = mesh(new THREE.PlaneGeometry(OD - T, DH), innerM, chamber, s * (inW / 2 - 0.005), FLOOR + DH / 2, T / 2); w.rotation.y = -s * Math.PI / 2; }

// 열선 (지그재그 관)
const coilM = new THREE.MeshStandardNodeMaterial({ roughness: 0.4, metalness: 0.6 });
coilM.colorNode = mix(color('#3a3330'), color('#5a2410'), U.heat);
coilM.emissiveNode = color('#ff5a14').mul(U.heat.pow(1.3)).mul(sin(time.mul(2.0).add(positionLocal.x.mul(3))).mul(0.12).add(1)).mul(7);
function coil(y) {
  const pts = [], n = 7, w = inW - 0.5, d = OD - T - 0.7;
  for (let i = 0; i <= n; i++) { const x = -w / 2 + w * i / n, za = i % 2 ? d / 2 : -d / 2; pts.push(new THREE.Vector3(x, y, za), new THREE.Vector3(x, y, -za)); }
  const path = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.1);
  mesh(new THREE.TubeGeometry(path, 260, 0.035, 8), coilM, chamber, 0, 0, T / 2, false);
}
coil(FLOOR + 0.08); coil(FLOOR + DH - 0.14);
// 크롬 랙
{
  const rodG = new THREE.CylinderGeometry(0.012, 0.012, inW - 0.1, 6); rodG.rotateZ(Math.PI / 2);
  for (let i = 0; i < 16; i++) mesh(rodG, chrome, chamber, 0, RACK - 0.095, -OD / 2 + T + 0.25 + i * (OD - T - 0.5) / 15, false);
  const sideG = new THREE.CylinderGeometry(0.016, 0.016, OD - T - 0.3, 6); sideG.rotateX(Math.PI / 2);
  for (const s of [-1, 1]) mesh(sideG, chrome, chamber, s * (inW / 2 - 0.08), RACK - 0.095, T / 2, false);
}

// ---------- 앞쪽 조작부 ----------
const panelY = FLOOR + DH + 0.47, front = OD / 2 + 0.03;
function dialTex(label) {
  return fontTex(cvs(256), (g) => {
  const r = g.createRadialGradient(128, 110, 10, 128, 128, 128); r.addColorStop(0, '#fbf5e8'); r.addColorStop(1, '#e8dcc4');
  g.fillStyle = r; g.beginPath(); g.arc(128, 128, 128, 0, 7); g.fill();
  g.strokeStyle = '#3a2a22'; g.fillStyle = '#3a2a22';
  for (let i = 0; i <= 40; i++) {
    const a = -Math.PI * 1.25 + i / 40 * Math.PI * 1.5, big = i % 5 === 0;
    g.lineWidth = big ? 3 : 1.4;
    g.beginPath(); g.moveTo(128 + Math.cos(a) * 112, 128 + Math.sin(a) * 112); g.lineTo(128 + Math.cos(a) * (big ? 92 : 100), 128 + Math.sin(a) * (big ? 92 : 100)); g.stroke();
  }
  g.strokeStyle = '#8e2430'; g.lineWidth = 7; g.beginPath(); g.arc(128, 128, 106, -Math.PI * 0.25 - 0.55, -Math.PI * 0.25); g.stroke();
  g.font = '600 30px Fredoka, Jua, sans-serif'; g.textAlign = 'center'; g.fillText(label, 128, 196);
  g.font = '500 20px Fredoka, Jua, sans-serif';
  [['50', -1.25], ['150', -0.5], ['250', 0.25]].forEach(([t, k]) => { const a = k * Math.PI; g.fillText(t, 128 + Math.cos(a) * 70, 136 + Math.sin(a) * 70); });
  });
}
export const needles = [];
[[-1.5, 'Temp'], [-0.62, 'Bake']].forEach(([x, label]) => {
  const g = new THREE.Group(); g.position.set(x, panelY, front); oven.add(g);
  mesh(new THREE.CircleGeometry(0.29, 40), new THREE.MeshStandardMaterial({ map: dialTex(label), roughness: 0.4 }), g, 0, 0, 0.005, false);
  mesh(new THREE.TorusGeometry(0.31, 0.035, 12, 40), chrome, g, 0, 0, 0.01);
  const n = new THREE.Group(); n.position.z = 0.025; g.add(n);
  mesh(new THREE.BoxGeometry(0.018, 0.24, 0.01), new THREE.MeshStandardMaterial({ color: '#8e2430', roughness: 0.4 }), n, 0, 0.1, 0, false);
  mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 16), chrome, n, 0, 0, 0, false).rotation.x = Math.PI / 2;
  // 유리 덮개
  const cover = mesh(new THREE.SphereGeometry(0.3, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.22), new THREE.MeshStandardMaterial({ color: '#ffffff', transparent: true, opacity: 0.12, roughness: 0.02, metalness: 0.2, depthWrite: false }), g, 0, 0, -0.27, false);
  cover.rotation.x = Math.PI / 2;
  n.rotation.z = Math.PI * 0.75; needles.push(n);
});
// 이름판
{
  const c = cvs(512, 160);
  const t = fontTex(c, (g) => {
    g.fillStyle = '#a52336'; g.fillRect(0, 0, 512, 160);
    g.strokeStyle = '#d8b56a'; g.lineWidth = 6; g.strokeRect(10, 10, 492, 140);
    g.fillStyle = '#ecd29a'; g.font = '600 70px Fredoka, Jua, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Wish Cookie', 256, 84);
  });
  const plate = mesh(rbox(0.96, 0.3, 0.04, 0.02), new THREE.MeshPhysicalMaterial({ map: t, roughness: 0.35, clearcoat: 1 }), oven, 0.42, panelY + 0.08, front, false);
  plate.userData.tex = c;
}
export const lamp = mesh(new THREE.SphereGeometry(0.045, 16, 10), new THREE.MeshStandardMaterial({ color: '#3a1a10', emissive: new THREE.Color('#ff9a3c'), emissiveIntensity: 0 }), oven, 0.42, panelY - 0.2, front, false);
for (const x of [1.3, 1.82]) {
  const k = mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.16, 32), berry, oven, x, panelY, front + 0.08); k.rotation.x = Math.PI / 2;
  const cap = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.03, 24), chrome, oven, x, panelY, front + 0.17); cap.rotation.x = Math.PI / 2;
  const grip = mesh(rbox(0.05, 0.28, 0.06, 0.02), berry, oven, x, panelY, front + 0.18); grip.rotation.z = 0.6;
}
// 다리
for (const x of [-1.95, 1.95]) for (const z of [-1.6, 1.6]) mesh(new THREE.SphereGeometry(0.17, 20, 12), chrome, oven, x, -0.03, z).scale.y = 0.85;

// ---------- 문 ----------
export const door = new THREE.Group(); door.position.set(0, FLOOR, OD / 2 + 0.05); oven.add(door);
mesh(rbox(OW, 0.5, 0.16, 0.07), enamel, door, 0, 0.25, 0);
mesh(rbox(OW, 0.48, 0.16, 0.07), enamel, door, 0, DH - 0.24, 0);
mesh(rbox(0.52, DH, 0.16, 0.07), enamel, door, -OW / 2 + 0.26, DH / 2, 0);
mesh(rbox(0.52, DH, 0.16, 0.07), enamel, door, OW / 2 - 0.26, DH / 2, 0);
// 창 크롬 테두리
{
  const gw = OW - 1.04, gh = DH - 0.98, cy = 0.5 + gh / 2 - 0.02;
  mesh(rbox(gw + 0.1, 0.05, 0.05, 0.02), chrome, door, 0, cy + gh / 2 + 0.025, 0.08, false);
  mesh(rbox(gw + 0.1, 0.05, 0.05, 0.02), chrome, door, 0, cy - gh / 2 - 0.025, 0.08, false);
  mesh(rbox(0.05, gh, 0.05, 0.02), chrome, door, -gw / 2 - 0.025, cy, 0.08, false);
  mesh(rbox(0.05, gh, 0.05, 0.02), chrome, door, gw / 2 + 0.025, cy, 0.08, false);
}
export const glassM = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 0.04, metalness: 0.3 });
glassM.colorNode = color('#2a1a12');
glassM.opacityNode = float(0.18);
glassM.emissiveNode = color('#ff8a3c').mul(U.heat).mul(0.35);
const glass = new THREE.Mesh(new THREE.PlaneGeometry(OW - 1.04, DH - 0.98), glassM); glass.position.set(0, 0.5 + (DH - 0.98) / 2 - 0.02, 0.06); glass.renderOrder = 2; door.add(glass);
// 황동 별 리벳과 캔디 줄무늬 손잡이
const star = new THREE.Shape();
for (let i=0;i<10;i++){
  const a=i*Math.PI/5, r=i%2 ? 0.068 : 0.15;
  star[i?'lineTo':'moveTo'](Math.sin(a)*r,Math.cos(a)*r);
}
const rivet = new THREE.ExtrudeGeometry(star,{depth:0.025,bevelSize:0.008,bevelThickness:0.008,bevelSegments:1});
for (const x of [-2.04,2.04]) for (const y of [.68,1.34,2]) mesh(rivet,chrome,door,x,y,.09,false);
const candy = new THREE.MeshStandardMaterial({color:'#fff4cd'});
for(let i=-6;i<=6;i++){
  const ring = mesh(new THREE.CylinderGeometry(.064,.064,.115,16),i%2?berry:candy,door,i*.115,DH-.24,.34,false);
  ring.rotation.z=Math.PI/2;
}
// 손잡이
{
  const bar = mesh(new THREE.CylinderGeometry(0.055, 0.055, OW - 1.0, 24), chrome, door, 0, DH - 0.24, 0.34); bar.rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.26, 14), chrome, door, s * (OW / 2 - 0.62), DH - 0.24, 0.2).rotation.x = Math.PI / 2;
}

// ---------- 열기 ----------
export const ovenLight = new THREE.PointLight('#ff9a52', 0, 7, 1.6); ovenLight.position.set(0, FLOOR + DH - 0.5, 0.2); oven.add(ovenLight);
const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex('rgba(255,170,90,1)', 'rgba(255,110,50,0)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
glow.scale.set(5.5, 3.6, 1); glow.position.set(0, FLOOR + DH / 2, OD / 2 + 0.5); oven.add(glow);

let heatNow = 0, needleK = 0;
export function ovenHeat(g) { heatNow = g; }
export function updateOven(dt) {
  U.heat.value += (heatNow - U.heat.value) * (1 - Math.exp(-dt * 6));
  const h = U.heat.value;
  ovenLight.intensity = h * 26; glow.material.opacity = h * 0.14; lamp.material.emissiveIntensity = h > 0.05 ? 4 : 0.3;
  needleK += (heatNow - needleK) * (1 - Math.exp(-dt * 2.2));
  needles[0].rotation.z = Math.PI * 0.75 - needleK * Math.PI * 1.15;
  needles[1].rotation.z = Math.PI * 0.75 - Math.min(1, needleK * 1.3) * Math.PI * 0.9;
}
