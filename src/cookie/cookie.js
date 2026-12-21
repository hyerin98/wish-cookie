import * as THREE from 'three/webgpu';
import {
  Fn, uv, attribute, positionLocal, positionView, normalLocal, normalView, texture, vec2, vec3, vec4, float, mix, smoothstep, select,
  frontFacing, faceDirection, mx_fractal_noise_float, mx_worley_noise_float, mx_noise_float, cross, dot, color, sin, modelViewMatrix
} from 'three/tsl';
import { cvs, tex, seeded } from '../core/utils.js';
import { U } from '../core/params.js';
import { Q } from '../core/renderer.js';
import { N, G1, hBuf, dBuf, uS } from '../fx/grids.js';
import { TW, ink, inkT, inkBlurT, inkWideT, refreshInk, clearInk } from './icing.js';

// ---------------------------------------------------------------
// 쿠키 = 모양의 부호 거리장(SDF)으로 만든 높이맵 메쉬
//  - 가장자리는 둥글게 떨어지고, 굽는 동안 가운데가 봉긋 부풀어요
//  - 색·기공·구움색·아이싱 두께/광택은 전부 TSL 셰이더에서 절차적으로
// ---------------------------------------------------------------
const M = 2 * N + 1;
const R_EDGE = 0.16, T0 = 0.15;
export const ck = { S: 3, dmax: 1, puff: 0, outline: [], frame: { w: 2, h: 2 }, coverage: 0, geo: null };
export const sdfV = new Float32Array(G1);
const inkV = new Float32Array(G1);
const inkS = cvs(N + 1), inkSx = inkS.getContext('2d', { willReadFrequently: true });

export const cookie = new THREE.Group();

// ---------- 셰이더 ----------
const aSdf = attribute('aSdf', 'float');
// 쪼개지는 선 (지그재그)
const crackX = float(0.5).add(sin(uv().y.mul(29)).mul(0.04)).add(sin(uv().y.mul(71)).mul(0.02)).add(sin(uv().y.mul(151)).mul(0.008));

// 표면 높이: 완만한 굴곡 + 작은 기공 + 미세한 반죽 입자
// 휴대폰에서는 한 번 만든 RGBA 텍스처에서 입자, 기공과 구움색을 읽는다.
const biscuitMap = Q.lite ? (() => {
  const r=seeded(912), c=cvs(512), g=c.getContext('2d');
  const pixels=g.createImageData(512,512), a=pixels.data;
  for(let i=0;i<a.length;i+=4){
    const x=i/4%512,y=Math.floor(i/2048);
    a[i]=128+33*Math.sin(x*.05+Math.cos(y*.04)*3)+26*Math.cos(y*.07+x*.02)+r()*25;
    a[i+1]=r()>.973 ? 205 : 0;
    a[i+2]=r()*255; a[i+3]=255;
  }
  g.putImageData(pixels,0,0);
  return tex(c,false);
})() : null;
const surface = Fn(([p]) => {
  const lo = mx_fractal_noise_float(vec3(p.mul(2.6), 0.0), 3, 2.0, 0.5);
  const cell = mx_worley_noise_float(vec3(p.mul(38.0), 1.7));
  const pit = smoothstep(0.0, 0.2, cell).oneMinus();
  const grain = mx_noise_float(vec3(p.mul(120.0), 3.1));
  return vec3(lo, pit, grain);
});

// 화면 미분으로 높이값을 법선으로 (Mikkelsen surface gradient)
const perturb = Fn(([H, Nv]) => {
  const sx = positionView.dFdx(), sy = positionView.dFdy();
  const hx = H.dFdx(), hy = H.dFdy();
  const r1 = cross(sy, Nv), r2 = cross(Nv, sx);
  const det = dot(sx, r1).mul(faceDirection);
  const grad = det.sign().mul(hx.mul(r1).add(hy.mul(r2)));
  return det.abs().mul(Nv).sub(grad).normalize();
});

const icingH = (u) => smoothstep(0.04, 0.85, texture(inkBlurT, u).a);

function cookieMaterial(side) {
  const m = new (Q.lite ? THREE.MeshStandardNodeMaterial : THREE.MeshPhysicalNodeMaterial)({ side: THREE.DoubleSide });
  const p = positionLocal.xz;
  const s = Q.lite ? texture(biscuitMap,uv()).rgb.mul(2).sub(vec3(1,0,1)) : surface(p);
  const lo = s.x, pit = s.y, grain = s.z;
  const bake = U.bake;

  // --- 아이싱 ---
  const ic = texture(inkT, uv());
  const ia = smoothstep(0.3, 0.7, ic.a);
  const wide = texture(inkWideT, uv()).a;
  const contact = wide.sub(ic.a).clamp(0, 1).mul(0.22);          // 아이싱 둘레 접촉 음영

  // --- 반죽 색 ---
  const edgeK = smoothstep(0.3, 0.0, aSdf);
  const sideK = smoothstep(0.92, 0.35, normalLocal.y);
  const raw = color('#ffbf69'), gold = color('#e28934'), deep = color('#a7622b'), crust = color('#7a411b');
  let c = mix(raw, gold, bake).mul(edgeK.mul(-0.24).add(1));
  c = mix(c, deep, bake.mul(edgeK.mul(U.edge).mul(0.85).add(sideK.mul(0.45)).add(lo.mul(0.12)).clamp(0, 1)));
  c = mix(c, crust, bake.mul(edgeK.pow(3)).mul(U.edge).mul(0.5));
  // 옆면은 xz 좌표 노이즈가 세로로 늘어나 털처럼 보여서 기공·입자를 빼요
  const flatK = sideK.oneMinus();
  c = c.mul(lo.mul(0.07).add(1)).mul(mix(1, 0.8, pit.mul(U.detail).mul(bake.mul(0.6).add(0.4)).mul(flatK)));
  c = c.mul(grain.mul(0.035).mul(flatK).add(1));
  // 속살 (쪼갰을 때 보이는 뒷면): 기공이 송송
  const inner = Q.lite ? color('#f3bb73') : mix(color('#ecc993'), color('#b47d43'), smoothstep(0.0, 0.25, mx_worley_noise_float(vec3(p.mul(26.0), 4.2))).oneMinus().mul(0.75));
  // --- 구울수록 생기는 표면 잔금 (크링클) : 가운데 볼록한 곳에서 살짝 갈라져요 ---
  const ridge = Q.lite ? float(0) : mx_fractal_noise_float(vec3(p.mul(5.5), 7.3), 2, 2.0, 0.5).abs().oneMinus();
  const crackle = smoothstep(0.93, 0.99, ridge).mul(smoothstep(0.12, 0.45, aSdf)).mul(bake.sub(0.35).max(0).mul(1.5).clamp(0, 1)).mul(ia.oneMinus());
  c = mix(c, c.mul(color('#c98a52')), crackle.mul(0.55));
  // 볼록한 윗면은 살짝 밝게 (설탕이 캐러멜화된 윤기)
  c = c.mul(float(1).add(smoothstep(0.2, 0.6, aSdf).mul(bake).mul(0.06)));

  const top = mix(c.mul(contact.oneMinus()), ic.rgb, ia);

  m.colorNode = vec4(select(frontFacing, top, inner), 1);

  // --- 거칠기 / 광택 ---
  m.roughnessNode = select(frontFacing, mix(float(0.74).add(lo.mul(0.06)).add(pit.mul(0.12)), U.icingRough, ia).add(crackle.mul(0.1)), float(0.9));
  m.metalnessNode = float(0);
  m.clearcoatNode = select(frontFacing, ia.mul(U.icingGloss), float(0));
  m.clearcoatRoughnessNode = float(0.24);
  m.sheenNode = select(frontFacing, color('#ffe2b8').mul(ia.oneMinus().mul(0.3)), vec3(0));
  m.sheenRoughnessNode = float(0.6);

  // --- 법선: 기공·굴곡(화면 미분) + 아이싱 볼륨(텍스처 차분) ---
  const Hn = lo.mul(0.006).sub(pit.mul(0.0028)).add(grain.mul(0.0005)).mul(U.detail).mul(ia.oneMinus()).mul(flatK);
  const e = 1 / 512;
  const hu = icingH(uv().add(vec2(e, 0))).sub(icingH(uv().sub(vec2(e, 0)))).div(2 * e);
  const hv = icingH(uv().add(vec2(0, e))).sub(icingH(uv().sub(vec2(0, e)))).div(2 * e);
  const k = float(0.035).mul(U.icingH).div(uS);
  const gLocal = vec3(hu.mul(k), 0, hv.mul(k).negate());
  const gView = modelViewMatrix.mul(vec4(gLocal, 0)).xyz;
  const nIcing = perturb(Hn, normalView).sub(gView).normalize();
  m.normalNode = select(frontFacing, nIcing, normalView);

  // 반죽 바깥, 쪼개진 반대쪽은 그리지 않아요
  m.maskNode = positionLocal.y.greaterThan(0.004).and(float(side).mul(uv().x.sub(crackX)).greaterThanEqual(0));
  return m;
}
export const halves = [cookieMaterial(-1), cookieMaterial(1)].map((mat) => {
  const g0 = new THREE.PlaneGeometry(0.01, 0.01); g0.setAttribute('aSdf', new THREE.BufferAttribute(new Float32Array(4), 1));
  const m = new THREE.Mesh(g0, mat); m.castShadow = m.receiveShadow = true; cookie.add(m); return m;
});

// 쿠키 밑 접촉 그림자 (쟁반에 붙어 있는 느낌)
const shData = new Uint8Array(G1 * 4), shT = new THREE.DataTexture(shData, N + 1, N + 1);
shT.magFilter = shT.minFilter = THREE.LinearFilter; shT.flipY = false;
const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#2a1408', alphaMap: shT, transparent: true, opacity: 0.5, depthWrite: false }));
contactShadow.rotation.x = -Math.PI / 2; contactShadow.position.y = 0.002; contactShadow.renderOrder = 1;
cookie.add(contactShadow);
export function setContactShadow(v) { contactShadow.material.opacity = 0.5 * v; }

const toC = (x, y, W) => [(x / ck.S + 0.5) * W, (0.5 - y / ck.S) * W];

// 손으로 자른 것처럼 윤곽에 아주 작은 불규칙함을 더해요 (같은 모양이면 늘 같은 모양)
function wobble(p) {
  const r = seeded(p.length * 7 + 3), ph = [r() * 6.28, r() * 6.28, r() * 6.28];
  const n = p.length;
  return p.map(([x, y], i) => {
    const a = (p[(i + 1) % n][0] - p[(i - 1 + n) % n][0]), b = (p[(i + 1) % n][1] - p[(i - 1 + n) % n][1]), L = Math.hypot(a, b) || 1;
    const t = i / n * Math.PI * 2;
    const o = (Math.sin(t * 7 + ph[0]) * 0.5 + Math.sin(t * 13 + ph[1]) * 0.3 + Math.sin(t * 29 + ph[2]) * 0.2) * 0.014;
    return [x + b / L * o, y - a / L * o];
  });
}

export function buildCookie(pts) {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), true, 'centripetal');
  let p = curve.getSpacedPoints(240).slice(0, -1).map((v) => [v.x, v.y]);
  p = wobble(p);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  p.forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  p = p.map(([x, y]) => [x - cx, y - cy]);
  ck.outline = p; ck.S = Math.max(x1 - x0, y1 - y0) + 0.34;
  ck.frame.w = x1 - x0; ck.frame.h = y1 - y0;
  const S = ck.S;

  // 거리장 (안쪽 양수, 바깥 음수) — 두 번 훑는 챔퍼 거리
  const sc = cvs(M), sg = sc.getContext('2d', { willReadFrequently: true });
  sg.fillStyle = '#fff'; sg.beginPath(); p.forEach(([x, y], i) => sg[i ? 'lineTo' : 'moveTo'](...toC(x, y, M))); sg.fill();
  const md = sg.getImageData(0, 0, M, M).data, D = new Float32Array(M * M), O = new Float32Array(M * M);
  for (let i = 0; i < M * M; i++) { const inside = md[i * 4 + 3] > 127; D[i] = inside ? 1e6 : 0; O[i] = inside ? 0 : 1e6; }
  const chamfer = (A, oob) => {
    const at = (x, y) => (x < 0 || y < 0 || x >= M || y >= M) ? oob : A[y * M + x];
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) { const i = y * M + x; if (A[i]) A[i] = Math.min(A[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414); }
    for (let y = M - 1; y >= 0; y--) for (let x = M - 1; x >= 0; x--) { const i = y * M + x; if (A[i]) A[i] = Math.min(A[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414); }
  };
  chamfer(D, 0); chamfer(O, 1e6);
  const k = S / (M - 1); ck.dmax = 0;
  for (let iy = 0; iy <= N; iy++) for (let ix = 0; ix <= N; ix++) {
    const j = (iy * 2) * M + ix * 2, d = (D[j] ? D[j] - 0.5 : 0.5 - O[j]) * k;
    sdfV[iy * (N + 1) + ix] = d; ck.dmax = Math.max(ck.dmax, d);
  }

  // 지오메트리
  if (ck.geo) ck.geo.dispose();
  const geo = new THREE.PlaneGeometry(S, S, N, N); geo.rotateX(-Math.PI / 2);
  const idx = geo.index.array, keep = [];
  for (let i = 0; i < idx.length; i += 3) if (Math.max(sdfV[idx[i]], sdfV[idx[i + 1]], sdfV[idx[i + 2]]) > -0.04) keep.push(idx[i], idx[i + 1], idx[i + 2]);
  geo.setIndex(keep);
  // 테두리 매끈하게: 바깥쪽 격자점을 거리장 기울기를 따라 실제 윤곽선 위로 옮겨요
  // (그대로 두면 위에서 볼 때 격자 계단 모양이 지글지글 보여요)
  {
    const pa = geo.attributes.position.array, cell = S / N;
    for (let iy = 0; iy <= N; iy++) for (let ix = 0; ix <= N; ix++) {
      const i = iy * (N + 1) + ix, d = sdfV[i];
      if (d > 0 || d < -0.05) continue;
      const sx = sdfV[iy * (N + 1) + Math.min(N, ix + 1)] - sdfV[iy * (N + 1) + Math.max(0, ix - 1)];
      const sz = sdfV[Math.min(N, iy + 1) * (N + 1) + ix] - sdfV[Math.max(0, iy - 1) * (N + 1) + ix];
      const L = Math.hypot(sx, sz); if (L < 1e-6) continue;
      const m = Math.min(-d, cell * 1.2);
      pa[i * 3] += sx / L * m; pa[i * 3 + 2] += sz / L * m;
    }
  }
  geo.setAttribute('aSdf', new THREE.BufferAttribute(sdfV.slice(), 1));
  ck.geo = geo;
  halves.forEach((h) => { h.geometry = geo; h.position.set(0, 0, 0); h.rotation.set(0, 0, 0); });

  // 접촉 그림자: 쿠키 테두리 바로 바깥으로 아주 짧게 번지는 음영 (거리장으로 계산)
  for (let iy = 0; iy <= N; iy++) for (let ix = 0; ix <= N; ix++) {
    const d = sdfV[iy * (N + 1) + ix], a = d > 0 ? 1 : Math.max(0, 1 + d / 0.07) ** 2;
    const j = ((N - iy) * (N + 1) + ix) * 4; shData[j] = shData[j + 1] = shData[j + 2] = a * 255; shData[j + 3] = 255;
  }
  shT.needsUpdate = true; contactShadow.scale.set(S, S, 1); contactShadow.material.opacity = 0.5;
  uS.value = S;
  ck.puff = 0; U.bake.value = 0;
  clearInk(); refresh(); pushGrids(false);
}

// 굽기 정도(puff)·아이싱 양에 따라 높이를 다시 계산
// 높이 단면: 가장자리는 거의 수직으로 서다가 위가 둥글게 말려요 (슈퍼타원)
const lowNoise = (() => { const r = seeded(31), a = [r() * 9, r() * 9, r() * 9, r() * 9]; return (x, z) => Math.sin(x * 2.3 + a[0]) * Math.cos(z * 2.1 + a[1]) * 0.6 + Math.sin(x * 4.7 + z * 3.9 + a[2]) * 0.4; })();
export function updateHeights(readInk=true) {
  const geo = ck.geo; if (!geo) return;
  if (readInk) {
    inkSx.clearRect(0, 0, N + 1, N + 1); inkSx.drawImage(ink, 0, 0, N + 1, N + 1);
    const id = inkSx.getImageData(0, 0, N + 1, N + 1).data;
    for (let i=0;i<G1;i++) inkV[i]=sdfV[i]>0?id[i*4+3]/255:0;
  }
  const pa = geo.attributes.position.array, puff = ck.puff, bake = U.bake.value;
  for (let i = 0; i < G1; i++) {
    const d = sdfV[i];
    if (d <= 0) { pa[i * 3 + 1] = Math.max(-0.1, d * 2.5); inkV[i] = 0; continue; }
    const e = Math.min(d / R_EDGE, 1), pr = Math.pow(1 - Math.pow(1 - e, 2.6), 1 / 2.6);
    const dome = Math.pow(Math.min(d / ck.dmax, 1), 0.7);
    const ia = inkV[i];
    const und = lowNoise(pa[i * 3], pa[i * 3 + 2]) * 0.012 * (0.3 + bake);
    pa[i * 3 + 1] = pr * (T0 + puff * 0.09 + dome * puff * 0.22 + und * e + ia * 0.022);
  }
  geo.attributes.position.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere();
}
export function refresh() { refreshInk(); updateHeights(); }
export const topY = () => T0 + ck.puff * 0.31;

export function measure() {
  let n = 0, m = 0;
  for (let i = 0; i < G1; i++) if (sdfV[i] > 0) { m++; if (inkV[i] > 0.15) n++; }
  ck.coverage = Math.min(1, n / Math.max(m, 1));
  return ck.coverage;
}

export function pushGrids(heightsOnly) {
  const ha = hBuf.value.array, pa = ck.geo.attributes.position.array;
  for (let i = 0; i < G1; i++) ha[i] = pa[i * 3 + 1];
  hBuf.value.needsUpdate = true;
  if (!heightsOnly) { dBuf.value.array.set(sdfV); dBuf.value.needsUpdate = true; }
}
export function hAt(x, z) {
  const pa = ck.geo.attributes.position.array, S = ck.S;
  const gx = Math.min(N - 0.001, Math.max(0, (x / S + 0.5) * N)), gz = Math.min(N - 0.001, Math.max(0, (z / S + 0.5) * N));
  const ix = gx | 0, iz = gz | 0, fx = gx - ix, fz = gz - iz, i = iz * (N + 1) + ix, y = (j) => pa[j * 3 + 1];
  return (y(i) * (1 - fx) + y(i + 1) * fx) * (1 - fz) + (y(i + N + 1) * (1 - fx) + y(i + N + 2) * fx) * fz;
}
export const sdfAt = (x, z) => { const S = ck.S; return sdfV[Math.round((z / S + 0.5) * N) * (N + 1) + Math.round((x / S + 0.5) * N)]; };
export { TW };
export const QN = Q.N;
