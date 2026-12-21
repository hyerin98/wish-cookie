import * as THREE from 'three/webgpu';
import {
  positionWorld, vec2, vec3, float, mix, smoothstep, color, floor, fract, hash, sin, time, instanceIndex, mx_fractal_noise_float, mx_noise_float, abs, min, max, uv, select
} from 'three/tsl';
import { mesh, rbox, seeded, cvs, tex, softTex, fontTex } from '../core/utils.js';
import { scene, Q } from '../core/renderer.js';
import { P } from '../core/params.js';

// ---------------------------------------------------------------
// 한밤의 미니어처 베이커리
//  전경: 쿠키 쟁반 / 중경: 촛불·코코아·밀대 / 배경: 레트로 오븐, 타일 벽, 창밖 눈 내리는 마을
// ---------------------------------------------------------------
export const TABLE_Y = -0.08;
export const WALL_Z = -10.2;
const kitchen = new THREE.Group(); scene.add(kitchen);

// ---------- 나무 식탁 (절차적 나뭇결) ----------
{
  const pw = positionWorld;
  const W = 1.05;                                    // 판자 폭
  const pid = floor(pw.x.div(W));
  const lx = fract(pw.x.div(W));
  const grain = mx_fractal_noise_float(vec3(pw.x.mul(7.0), pw.z.mul(0.45), pid.mul(13.1)), Q.lite ? 2 : 4, 2.0, 0.55);
  const fine = mx_noise_float(vec3(pw.x.mul(60), pw.z.mul(3), pid));
  const rings = sin(pw.x.mul(28).add(grain.mul(7)).add(pid.mul(3))).mul(0.5).add(0.5);
  const tint = hash(pid.add(7)).sub(0.5).mul(0.16).add(1);
  let c = mix(color('#4d2c18'), color('#7a4a2b'), grain.mul(0.5).add(0.5).clamp(0, 1));
  c = mix(c, color('#3b2112'), rings.pow(6).mul(0.35)).mul(tint).mul(fine.mul(0.05).add(1));
  const seam = smoothstep(0.0, 0.012, lx).mul(smoothstep(1.0, 0.988, lx));
  c = c.mul(mix(0.35, 1.0, seam));
  const m = new THREE.MeshPhysicalNodeMaterial();
  m.colorNode = c;
  m.roughnessNode = mix(0.42, 0.7, grain.mul(0.5).add(0.5)).add(seam.oneMinus().mul(0.3));
  m.clearcoatNode = ['high', 'ultra'].includes(Q.tier) ? float(0.25) : float(0);
  m.clearcoatRoughnessNode = float(0.35);
  const table = mesh(new THREE.PlaneGeometry(36, 24), m, kitchen, 0, TABLE_Y, -1.5);
  table.rotation.x = -Math.PI / 2; table.castShadow = false;
}

// ---------- 벽: 아래는 크림색 서브웨이 타일, 위는 버터색 회벽, 창문 구멍 ----------
const WIN = { x0: -8.4, x1: -4.4, y0: 1.9, y1: 5.5 };
{
  const shape = new THREE.Shape();
  shape.moveTo(-20, TABLE_Y); shape.lineTo(20, TABLE_Y); shape.lineTo(20, 12); shape.lineTo(-20, 12); shape.lineTo(-20, TABLE_Y);
  const hole = new THREE.Path(); hole.moveTo(WIN.x0, WIN.y0); hole.lineTo(WIN.x0, WIN.y1); hole.lineTo(WIN.x1, WIN.y1); hole.lineTo(WIN.x1, WIN.y0); hole.lineTo(WIN.x0, WIN.y0);
  shape.holes.push(hole);
  const pw = positionWorld, TILE_TOP = 3.2;
  const tw = 0.62, th = 0.31;
  const row = floor(pw.y.div(th));
  const tx = pw.x.div(tw).add(row.mod(2).mul(0.5));
  const cell = vec2(fract(tx), fract(pw.y.div(th)));
  const grout = min(min(cell.x, cell.x.oneMinus()).mul(tw), min(cell.y, cell.y.oneMinus()).mul(th));
  const gk = smoothstep(0.008, 0.02, grout);
  const tileId = floor(tx).add(row.mul(57));
  const tileC = color('#efe2cc').mul(hash(tileId).sub(0.5).mul(0.07).add(1)).mul(mx_noise_float(vec3(pw.xy.mul(3), 1)).mul(0.03).add(1));
  const plaster = mix(color('#cdb391'), color('#dcc5a3'), mx_fractal_noise_float(vec3(pw.xy.mul(0.8), 3), Q.lite ? 1 : 3, 2, 0.5).mul(0.5).add(0.5));
  const isTile = pw.y.lessThan(TILE_TOP);
  const m = new THREE.MeshStandardNodeMaterial();
  m.colorNode = select(isTile, mix(color('#a8957d'), tileC, gk), plaster);
  // 타일 가장자리는 유약이 둥글게 말려서 살짝 더 반짝여요
  m.roughnessNode = select(isTile, mix(0.85, mix(0.12, 0.22, smoothstep(0.02, 0.08, grout)), gk), float(0.88));
  const wall = mesh(new THREE.ShapeGeometry(shape), m, kitchen, 0, 0, WALL_Z); wall.castShadow = false;
  // 타일 위 나무 몰딩
  mesh(rbox(40, 0.12, 0.16, 0.04), new THREE.MeshStandardMaterial({ color: '#5a3825', roughness: 0.6 }), kitchen, 0, TILE_TOP + 0.06, WALL_Z + 0.08);
}

// ---------- 창문 + 창밖 마을 ----------
export const windowGroup = new THREE.Group(); kitchen.add(windowGroup);
{
  const frameM = new THREE.MeshStandardMaterial({ color: '#e6d6bc', roughness: 0.55 });
  const cx = (WIN.x0 + WIN.x1) / 2, cy = (WIN.y0 + WIN.y1) / 2, w = WIN.x1 - WIN.x0, h = WIN.y1 - WIN.y0, z = WALL_Z;
  const f = 0.16, d = 0.5;
  mesh(rbox(w + f * 2, f, d, 0.03), frameM, windowGroup, cx, WIN.y1 + f / 2, z);
  mesh(rbox(w + f * 2 + 0.3, f * 1.2, d + 0.3, 0.04), frameM, windowGroup, cx, WIN.y0 - f * 0.6, z + 0.1);
  mesh(rbox(f, h, d, 0.03), frameM, windowGroup, WIN.x0 - f / 2, cy, z);
  mesh(rbox(f, h, d, 0.03), frameM, windowGroup, WIN.x1 + f / 2, cy, z);
  mesh(rbox(0.07, h, 0.12, 0.02), frameM, windowGroup, cx, cy, z - 0.15);
  mesh(rbox(w, 0.07, 0.12, 0.02), frameM, windowGroup, cx, cy + 0.25, z - 0.15);
  // 유리 (방 안 불빛이 살짝 비쳐요)
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ color: '#9fb2d8', transparent: true, opacity: 0.08, roughness: 0.04, metalness: 0.1, depthWrite: false }));
  glass.position.set(cx, cy, z - 0.18); windowGroup.add(glass);
  // 하늘
  const sky = new THREE.MeshBasicNodeMaterial({ fog: false });
  const v = uv().y;
  const stars = smoothstep(0.985, 1.0, hash(floor(uv().mul(vec2(220, 140))).dot(vec2(1, 157)))).mul(smoothstep(0.35, 0.9, v)).mul(0.9);
  sky.colorNode = mix(color('#2b3c66'), color('#0b1430'), smoothstep(0.1, 0.9, v)).add(stars);
  const skyM = new THREE.Mesh(new THREE.PlaneGeometry(26, 14), sky); skyM.position.set(cx, 4, -22); windowGroup.add(skyM);
  // 눈 덮인 마을 실루엣과 따뜻한 창불
  const r = seeded(19);
  const houseM = new THREE.MeshStandardMaterial({ color: '#1d2238', roughness: 1, fog: false });
  const snowM = new THREE.MeshStandardMaterial({ color: '#dfe6f5', roughness: 1, fog: false, emissive: new THREE.Color('#5c6f99'), emissiveIntensity: 0.25 });
  const litM = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffb466').multiplyScalar(2.2), fog: false });
  for (let i = 0; i < 7; i++) {
    const hx = cx - 5 + i * 1.7 + r() * 0.6, hz = -17 - r() * 3, hw = 1 + r() * 0.6, hh = 0.9 + r() * 1.2;
    mesh(new THREE.BoxGeometry(hw, hh, 1), houseM, windowGroup, hx, hh / 2 - 0.2, hz, false);
    const roof = mesh(new THREE.CylinderGeometry(0, hw * 0.78, 0.7, 4, 1), snowM, windowGroup, hx, hh - 0.2 + 0.35, hz, false); roof.rotation.y = Math.PI / 4; roof.scale.z = 0.75;
    for (let k = 0; k < 2; k++) if (r() > 0.3) mesh(new THREE.PlaneGeometry(0.16, 0.2), litM, windowGroup, hx - hw * 0.25 + k * hw * 0.5, hh * 0.45, hz + 0.51, false);
  }
  const ground = mesh(new THREE.PlaneGeometry(30, 12), snowM, windowGroup, cx, -0.2, -17, false); ground.rotation.x = -Math.PI / 2;
}

// ---------- 전구 가랜드 (벽 위를 가로질러 축 늘어져요) ----------
export const garland = new THREE.Group(); kitchen.add(garland);
{
  const pts = [];
  const spans = [[-11, 5.9], [-6.4, 6.1], [-2.6, 6.0], [2.6, 6.0], [6.4, 6.1], [11, 5.9]];
  for (let s = 0; s < spans.length - 1; s++) {
    const [x0, y0] = spans[s], [x1, y1] = spans[s + 1];
    for (let i = 0; i < 24; i++) { const k = i / 24; pts.push(new THREE.Vector3(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k - Math.sin(k * Math.PI) * 0.55, WALL_Z + 0.25)); }
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  mesh(new THREE.TubeGeometry(curve, 300, 0.014, 5), new THREE.MeshStandardMaterial({ color: '#1f2a1c', roughness: 0.7 }), garland, 0, 0, 0, false);
  const NB = 44;
  const bm = new THREE.MeshBasicNodeMaterial();
  const fi = instanceIndex.toFloat();
  const pal = mix(color('#ffcf86'), color('#ffe9c4'), hash(fi.add(3)));
  const tw = sin(time.mul(hash(fi.add(5)).mul(1.6).add(0.5)).add(fi.mul(2.1))).mul(0.25).add(0.85);
  bm.colorNode = pal.mul(tw).mul(6.0);
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 12, 8), bm, NB);
  const o = new THREE.Object3D();
  for (let i = 0; i < NB; i++) { const p = curve.getPointAt((i + 0.5) / NB); o.position.set(p.x, p.y - 0.07, p.z + 0.02); o.scale.set(1, 1.3, 1); o.updateMatrix(); bulbs.setMatrixAt(i, o.matrix); }
  garland.add(bulbs);
}

// ---------- 리스 (오븐 위 벽) ----------
{
  const g = new THREE.Group(); g.position.set(0, 5.15, WALL_Z + 0.2); kitchen.add(g);
  const r = seeded(5);
  const leafM = new THREE.MeshStandardMaterial({ color: '#2c4a2e', roughness: 0.75 });
  const leaf2 = new THREE.MeshStandardMaterial({ color: '#3e6340', roughness: 0.7 });
  mesh(new THREE.TorusGeometry(0.62, 0.14, 10, 40), new THREE.MeshStandardMaterial({ color: '#203823', roughness: 0.9 }), g, 0, 0, 0, false);
  const lg = new THREE.ConeGeometry(0.05, 0.3, 5); lg.translate(0, 0.15, 0);
  const NL = 170, leaves = [new THREE.InstancedMesh(lg, leafM, NL), new THREE.InstancedMesh(lg, leaf2, NL)];
  const o = new THREE.Object3D();
  leaves.forEach((im) => {
    for (let i = 0; i < NL; i++) {
      const a = r() * Math.PI * 2, rr = 0.62 + (r() - 0.5) * 0.22;
      o.position.set(Math.cos(a) * rr, Math.sin(a) * rr, (r() - 0.3) * 0.18);
      o.rotation.set((r() - 0.5) * 1.6, (r() - 0.5) * 1.2, a + Math.PI / 2 + (r() - 0.5) * 1.4);
      o.scale.setScalar(0.7 + r() * 0.6); o.updateMatrix(); im.setMatrixAt(i, o.matrix);
    }
    g.add(im);
  });
  const berryM = new THREE.MeshPhysicalMaterial({ color: '#8a1b26', roughness: 0.25, clearcoat: 1 });
  for (let i = 0; i < 16; i++) { const a = r() * Math.PI * 2, rr = 0.62 + (r() - 0.5) * 0.2; mesh(new THREE.SphereGeometry(0.045, 10, 8), berryM, g, Math.cos(a) * rr, Math.sin(a) * rr, 0.14, false); }
  // 벨벳 리본
  const bowM = new THREE.MeshPhysicalMaterial({ color: '#7a1c27', roughness: 0.6, sheen: 1, sheenColor: new THREE.Color('#e0707c'), sheenRoughness: 0.5 });
  for (const s of [-1, 1]) {
    const loop = mesh(new THREE.TorusGeometry(0.14, 0.045, 8, 20), bowM, g, s * 0.14, -0.6, 0.2, false); loop.scale.set(1.2, 0.75, 0.6); loop.rotation.z = s * 0.3;
    const tail = mesh(rbox(0.09, 0.36, 0.02, 0.01), bowM, g, s * 0.1, -0.8, 0.18, false); tail.rotation.z = s * 0.35;
  }
  mesh(new THREE.SphereGeometry(0.06, 12, 8), bowM, g, 0, -0.6, 0.23, false);
}

// ---------- 선반과 유리병 (오른쪽 벽) ----------
{
  const wood = new THREE.MeshStandardMaterial({ color: '#6a432b', roughness: 0.55 });
  const x0 = 5.9, y0 = 3.75, z = WALL_Z + 0.42;
  mesh(rbox(3.6, 0.1, 0.8, 0.03), wood, kitchen, x0, y0, z);
  for (const dx of [-1.4, 1.4]) mesh(rbox(0.08, 0.4, 0.5, 0.02), wood, kitchen, x0 + dx, y0 - 0.25, WALL_Z + 0.27);
  const glassM = new THREE.MeshStandardMaterial({ color: '#f3efe6', transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0.0, depthWrite: false });
  const lidM = new THREE.MeshStandardMaterial({ color: '#c79a48', metalness: 0.9, roughness: 0.3, envMapIntensity: 2.5 });
  const ckM = new THREE.MeshStandardMaterial({ color: '#c98b4c', roughness: 0.8 });
  const icM = new THREE.MeshStandardMaterial({ color: '#f5efe2', roughness: 0.4 });
  [[-0.95, 0.42, 0.85], [0.05, 0.34, 1.1], [1.0, 0.3, 0.7]].forEach(([dx, rad, hgt], j) => {
    const x = x0 + dx, y = y0 + 0.05;
    const jar = mesh(new THREE.CylinderGeometry(rad, rad, hgt, 32, 1, true), glassM, kitchen, x, y + hgt / 2, z, false); jar.renderOrder = 3;
    mesh(new THREE.CylinderGeometry(rad * 1.03, rad * 1.03, 0.1, 32), lidM, kitchen, x, y + hgt + 0.05, z);
    const n = Math.floor(hgt / 0.09);
    for (let i = 0; i < n; i++) { const c = mesh(new THREE.CylinderGeometry(rad * 0.8, rad * 0.8, 0.07, 20), i % 3 === 1 && j !== 1 ? icM : ckM, kitchen, x + Math.sin(i * 2.1) * 0.03, y + 0.05 + i * 0.085, z, false); c.rotation.z = Math.sin(i * 1.7) * 0.15; }
  });
}

// ---------- 소품: 촛불, 코코아, 밀대, 별 쿠키커터, 밀가루 자루 ----------
export const candle = new THREE.Group(); kitchen.add(candle);
export let candleLight, flame;
{
  candle.position.set(-2.85, TABLE_Y, -1.05);
  const brass = new THREE.MeshStandardMaterial({ color: '#c9a04f', metalness: 0.95, roughness: 0.28, envMapIntensity: 2.5 });
  mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.05, 32), brass, candle, 0, 0.025, 0);
  const wax = new THREE.MeshPhysicalMaterial({ color: '#f4ead8', roughness: 0.55, sheen: 0.4, sheenColor: new THREE.Color('#fff0d8') });
  mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.72, 28), wax, candle, 0, 0.41, 0);
  mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 6), new THREE.MeshBasicMaterial({ color: '#201510' }), candle, 0, 0.8, 0, false);
  flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex('rgba(255,236,200,1)', 'rgba(255,140,40,0)'), color: new THREE.Color(3, 2.2, 1.2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  flame.scale.set(0.12, 0.26, 1); flame.position.set(0, 0.92, 0); candle.add(flame);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softTex('rgba(255,170,80,.35)', 'rgba(255,120,40,0)'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.setScalar(1.1); halo.position.set(0, 0.9, 0); candle.add(halo);
  candleLight = new THREE.PointLight('#ffae5e', P.candleInt, 7, 1.8); candleLight.position.set(0, 1.05, 0);
  if (!Q.lite) candle.add(candleLight); // 휴대폰에선 촛불 빛 생략 (불꽃·후광 스프라이트는 그대로)
}
{
  // 코코아 머그
  const g = new THREE.Group(); g.position.set(2.8, TABLE_Y, -1.5); g.rotation.y = -0.6; kitchen.add(g);
  const prof = [[0, 0], [0.3, 0], [0.33, 0.03], [0.34, 0.6], [0.36, 0.62], [0.34, 0.63], [0.3, 0.6], [0.29, 0.05], [0, 0.05]].map(([x, y]) => new THREE.Vector2(x, y));
  const glaze = new THREE.MeshPhysicalMaterial({ color: '#7d1f2a', roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 });
  mesh(new THREE.LatheGeometry(prof, 40), glaze, g);
  const hdl = mesh(new THREE.TorusGeometry(0.16, 0.04, 10, 24, Math.PI * 1.25), glaze, g, 0.36, 0.33, 0); hdl.rotation.z = -Math.PI * 0.62;
  const cocoa = mesh(new THREE.CircleGeometry(0.29, 32), new THREE.MeshPhysicalMaterial({ color: '#4a2717', roughness: 0.2, clearcoat: 0.6 }), g, 0, 0.55, 0); cocoa.rotation.x = -Math.PI / 2;
  const mm = new THREE.MeshStandardMaterial({ color: '#fbf6ee', roughness: 0.85 });
  [[0.08, 0.05, 0.3], [-0.1, 0.07, 1.2], [0.02, -0.11, 2.4]].forEach(([x, z, ry]) => { const b = mesh(rbox(0.12, 0.08, 0.12, 0.035), mm, g, x, 0.58, z); b.rotation.set(0.15, ry, 0.1); });
}
{
  // 밀대
  const g = new THREE.Group(); g.position.set(-3.5, TABLE_Y + 0.13, -3.9); g.rotation.y = 0.5; kitchen.add(g);
  const wood = new THREE.MeshStandardMaterial({ color: '#c39466', roughness: 0.6 });
  const b = mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.7, 28), wood, g); b.rotation.z = Math.PI / 2;
  for (const s of [-1, 1]) { const h = mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.4, 16), wood, g, s * 1.05, 0, 0); h.rotation.z = Math.PI / 2; mesh(new THREE.SphereGeometry(0.07, 14, 10), wood, g, s * 1.26, 0, 0); }
}
{
  // 별 쿠키커터
  const outer = new THREE.Shape(), inner = new THREE.Path();
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI / 2 + i * Math.PI / 5, r1 = i % 2 ? 0.2 : 0.46, r2 = r1 - 0.03;
    outer[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r1, Math.sin(a) * r1); inner[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r2, Math.sin(a) * r2);
  }
  outer.holes.push(inner);
  const geo = new THREE.ExtrudeGeometry(outer, { depth: 0.16, bevelEnabled: false, curveSegments: 1 });
  const cut = mesh(geo, new THREE.MeshStandardMaterial({ color: '#d9c7a8', metalness: 1, roughness: 0.28, envMapIntensity: 3 }), kitchen, 2.45, TABLE_Y, 1.45);
  cut.rotation.set(-Math.PI / 2, 0, 0.4);
}
{
  // 밀가루 자루 (오븐 옆)
  const g = new THREE.Group(); g.position.set(-3.75, TABLE_Y, -6.3); g.rotation.y = 0.35; kitchen.add(g);
  const geo = new THREE.SphereGeometry(0.75, 36, 24); const pa = geo.attributes.position;
  for (let i = 0; i < pa.count; i++) {
    let x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i);
    y = y < 0 ? y * 0.55 : y * 1.25; const pinch = y > 0.55 ? 1 - (y - 0.55) * 0.9 : 1;
    pa.setXYZ(i, x * pinch * (1 + Math.sin(y * 9 + x * 3) * 0.02), y + 0.42, z * pinch * 0.8);
  }
  geo.computeVertexNormals();
  const sackT = fontTex(cvs(512, 256), (x) => {
    const r = seeded(11); x.fillStyle = '#e9dcc3'; x.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(120,95,60,${r() * 0.06})`; x.fillRect(r() * 512, r() * 256, 2, 1); }
    x.fillStyle = '#7a1c27'; x.font = '700 60px Gaegu, sans-serif'; x.textAlign = 'center'; x.fillText('FLOUR', 256 + 128, 150);
    x.fillStyle = 'rgba(122,28,39,.8)'; x.fillRect(256 + 40, 170, 176, 3);
  });
  const sack = mesh(geo, new THREE.MeshStandardMaterial({ map: sackT, roughness: 0.95 }), g);
  mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.1, 16), new THREE.MeshStandardMaterial({ color: '#8b6a45', roughness: 0.9 }), g, 0, 1.33, 0);
  sack.castShadow = true;
}

// ---------- 애니메이션 ----------
export function updateKitchen(t, reduce) {
  if (!reduce) {
    const fl = 1 + Math.sin(t * 13.1) * 0.05 + Math.sin(t * 7.3) * 0.06 + Math.sin(t * 23.7) * 0.03;
    candleLight.intensity = P.candleInt * fl;
    flame.scale.set(0.12 * (2 - fl), 0.26 * fl, 1);
    flame.position.x = Math.sin(t * 3.1) * 0.006;
  }
}
export { kitchen };
