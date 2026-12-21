import * as THREE from 'three/webgpu';
import {
  Fn, If, abs, atomicAdd, atomicLoad, atomicStore, uint, uv, positionLocal, texture, uniform, select, sin, vec2, vec3, vec4, float, color, mix,
  step as stepN, hash, time, deltaTime, instanceIndex, instancedArray, smoothstep
} from 'three/tsl';
import { softTex, seeded } from '../core/utils.js';
import { GPU, Q } from '../core/renderer.js';
import { P } from '../core/params.js';
import { N, hBuf, dBuf, uS, uDt, uBlowAcc, uBlowPow, uMelt, uMeltAmt, sampleGrid } from './grids.js';
import { ck, sdfV, hAt } from '../cookie/cookie.js';
import { ictx, TW } from '../cookie/icing.js';

const roundMask = uv().sub(0.5).length().lessThan(0.5);
const steamTex = softTex('rgba(255,255,255,.9)', 'rgba(255,255,255,0)');

// ---------------------------------------------------------------
// 김 (GPU compute): 뜨거울수록 많이, 후~ 불면 바람 방향으로 휘어요
// ---------------------------------------------------------------
const NS = Q.steam;
const sPos = instancedArray(NS, 'vec4'), sLife = instancedArray(NS, 'vec4');
export const steamU = { emit: uniform(0), blow: uniform(0), cen: uniform(new THREE.Vector3()), area: uniform(new THREE.Vector2(2, 2)) };
export const steamUpdate = Fn(() => {
  const p = sPos.element(instanceIndex), L = sLife.element(instanceIndex), fi = instanceIndex.toFloat();
  If(L.x.greaterThan(0), () => {
    const age = float(1).sub(L.x.div(L.y.max(0.001)));
    L.x.subAssign(uDt.mul(steamU.blow.mul(1.4).add(1)));
    // 위로 피어오르다 퍼지는 소용돌이 + 바람(뒤쪽 -z, 약간 위)
    const curl = sin(time.mul(1.7).add(fi.mul(0.37)).add(p.y.mul(3.0))).mul(0.22);
    p.y.addAssign(uDt.mul(float(0.75).sub(steamU.blow.mul(0.25)).add(age.mul(0.2))));
    p.x.addAssign(uDt.mul(curl.add(hash(fi.add(9)).sub(0.5).mul(0.2))));
    p.z.subAssign(uDt.mul(steamU.blow.mul(3.2).mul(age.mul(0.8).add(0.4))).sub(uDt.mul(sin(time.add(fi)).mul(0.08))));
  }).Else(() => {
    If(hash(fi.add(time.mul(613.7))).lessThan(steamU.emit.mul(uDt).mul(0.08)), () => {
      const mx = hash(fi.mul(1.37).add(time.mul(91.3))).sub(0.5), mz = hash(fi.mul(2.11).add(time.mul(57.9))).sub(0.5);
      p.assign(vec4(steamU.cen.x.add(mx.mul(steamU.area.x)), steamU.cen.y, steamU.cen.z.add(mz.mul(steamU.area.y)), 0));
      const lf = hash(fi.mul(3.3).add(time)).mul(1.2).add(1.6);
      L.assign(vec4(lf, lf, 0, 0));
    });
  });
})().compute(NS);
{
  const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
  const L = sLife.toAttribute(), k = float(1).sub(L.x.div(L.y.max(0.001)));
  m.positionNode = sPos.toAttribute().xyz;
  // 밝은 종이 위에서도 보이게: 살짝 회색빛 도는 연기, 올라갈수록 커지고 옅어져요
  m.colorNode = mix(color('#d9d1c8'), color('#f4efe9'), k);
  m.opacityNode = texture(steamTex, uv()).a.mul(sin(k.sqrt().mul(Math.PI))).mul(0.26).mul(stepN(0.0001, L.x));
  m.scaleNode = k.mul(0.75).add(0.18);
  var steamSp = new THREE.Sprite(m); steamSp.count = NS; steamSp.frustumCulled = false; steamSp.renderOrder = 4;
}
export const steam = steamSp;

// ---------------------------------------------------------------
// 부엌 공기 속 먼지 반짝임 + 창밖 눈
// ---------------------------------------------------------------
const NG = GPU ? 500 : 200, gPos = instancedArray(NG, 'vec4');
export const dustInit = Fn(() => {
  const fi = instanceIndex.toFloat();
  gPos.element(instanceIndex).assign(vec4(hash(fi).sub(0.5).mul(14), hash(fi.add(17)).mul(5).add(0.3), hash(fi.add(41)).mul(-9).sub(1.5), 0));
})().compute(NG);
export const dustUpdate = Fn(() => {
  const p = gPos.element(instanceIndex), fi = instanceIndex.toFloat();
  p.y.addAssign(deltaTime.mul(hash(fi.add(5)).mul(0.06).add(0.015)));
  p.x.addAssign(sin(time.mul(0.4).add(fi)).mul(deltaTime).mul(0.08));
  If(p.y.greaterThan(5.3), () => { p.y.assign(0.3); });
})().compute(NG);
{
  const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const fi = instanceIndex.toFloat();
  m.positionNode = gPos.toAttribute().xyz;
  m.colorNode = color('#ffd9a0').mul(1.4);
  m.opacityNode = texture(steamTex, uv()).a.mul(sin(time.mul(hash(fi.add(3)).mul(1.5).add(0.4)).add(fi)).mul(0.5).add(0.5)).mul(0.22);
  m.scaleNode = hash(fi.add(9)).mul(0.03).add(0.012);
  var dustSp = new THREE.Sprite(m); dustSp.count = NG; dustSp.frustumCulled = false;
}
export const dust = dustSp;

// 창밖 눈: 창문 뒤 상자 안에서만 내려요 (벽이 가려줘요)
export const SNOW_BOX = { x0: -9.4, x1: -3.0, y0: 0.6, y1: 7.5, z0: -14.0, z1: -11.0 };
const NW = Q.snow, wPos = instancedArray(NW, 'vec4');
const B = SNOW_BOX;
export const snowInit = Fn(() => {
  const fi = instanceIndex.toFloat();
  wPos.element(instanceIndex).assign(vec4(mix(B.x0, B.x1, hash(fi)), mix(B.y0, B.y1, hash(fi.add(3))), mix(B.z0, B.z1, hash(fi.add(5))), 0));
})().compute(NW);
export const snowUpdate = Fn(() => {
  const p = wPos.element(instanceIndex), fi = instanceIndex.toFloat();
  p.y.subAssign(deltaTime.mul(hash(fi.add(7)).mul(0.35).add(0.25)));
  p.x.addAssign(sin(time.mul(0.6).add(fi.mul(1.3))).mul(deltaTime).mul(0.18));
  If(p.y.lessThan(B.y0), () => { p.y.assign(B.y1); });
})().compute(NW);
{
  const m = new THREE.SpriteNodeMaterial({ transparent: true, depthWrite: false });
  const fi = instanceIndex.toFloat();
  m.positionNode = wPos.toAttribute().xyz;
  m.colorNode = color('#e9eefb');
  m.opacityNode = texture(steamTex, uv()).a.mul(0.75);
  m.scaleNode = hash(fi.add(9)).mul(0.05).add(0.025);
  var snowSp = new THREE.Sprite(m); snowSp.count = NW; snowSp.frustumCulled = false;
}
export const snow = snowSp;

// ---------------------------------------------------------------
// 슈가파우더: 구우면 솔솔 내려앉고, 후~ 불면 앞쪽부터 날아가 쟁반·식탁에 쌓여요
// ---------------------------------------------------------------
const NP = Q.sugar;
const sgP = instancedArray(new Float32Array(NP * 4), 'vec4'), sgV = instancedArray(NP, 'vec4'), sgH = instancedArray(new Float32Array(NP * 4), 'vec4');
export const sugarStep = Fn(() => {
  const p = sgP.element(instanceIndex), v = sgV.element(instanceIndex), h = sgH.element(instanceIndex), fi = instanceIndex.toFloat();
  If(p.w.equal(0), () => {
    // 체에서 떨어지며 살랑살랑
    p.y.subAssign(uDt.mul(hash(fi.add(2)).mul(0.9).add(0.55)));
    p.x.addAssign(sin(p.y.mul(9).add(fi)).mul(uDt).mul(0.08));
    If(p.y.lessThanEqual(h.y), () => { p.assign(vec4(h.xyz, 1)); });
  }).ElseIf(p.w.equal(1), () => {
    const front = h.z.div(uS).add(0.5).clamp(0, 1);
    If(uBlowPow.greaterThan(0).and(hash(fi.mul(0.73)).mul(0.8).add(float(1).sub(front).mul(0.2)).lessThan(uBlowAcc.mul(1.06))), () => {
      p.w.assign(2);
      v.assign(vec4(h.x.mul(0.8).add(hash(fi.add(5)).sub(0.5).mul(0.9)), hash(fi.add(6)).mul(0.9).add(0.35), hash(fi.add(7)).mul(-1.8).sub(0.5), 0));
    });
  }).ElseIf(p.w.equal(2), () => {
    v.y.subAssign(uDt.mul(2.4)); v.z.subAssign(uDt.mul(uBlowPow).mul(2.2));
    v.x.mulAssign(0.985); v.y.mulAssign(0.985); v.z.mulAssign(0.985);
    p.x.addAssign(v.x.mul(uDt)); p.y.addAssign(v.y.mul(uDt)); p.z.addAssign(v.z.mul(uDt));
    const fl = select(abs(p.x).lessThan(1.6).and(abs(p.z).lessThan(1.6)), float(0.002), float(-0.056));
    If(p.y.lessThan(fl), () => { p.y.assign(fl); p.w.assign(3); });
  });
})().compute(NP);
{
  const m = new THREE.SpriteNodeMaterial();
  const fi = instanceIndex.toFloat();
  m.positionNode = sgP.toAttribute().xyz;
  m.colorNode = color('#f4efe6').mul(hash(fi.add(31)).mul(0.1).add(0.9));
  // 쿠키 위에 내려앉은 가루(state 1)는 셰이더의 가루 막이 대신 보여줘요 (알갱이가 아이싱 위에 지저분하게 박혀 보이지 않게)
  const stt = sgP.toAttribute().w;
  m.scaleNode = sgH.toAttribute().w.mul(select(stt.equal(1), float(0), float(1)));
  m.opacityNode = texture(steamTex, uv()).a.mul(0.9);
  m.transparent = true; m.depthWrite = false;
  var sugarSp = new THREE.Sprite(m); sugarSp.count = NP; sugarSp.frustumCulled = false; sugarSp.visible = false;
}
export const sugar = sugarSp;
export function placeSugar(drop) {
  const r = seeded(77), hp = sgH.value.array, pp = sgP.value.array, S = ck.S;
  const sz = (GPU ? 0.009 : 0.015) * P.particleScale;
  let n = 0, guard = 0;
  while (n < NP && guard++ < NP * 20) {
    const x = (r() - 0.5) * S, z = (r() - 0.5) * S;
    const gx = Math.round((x / S + 0.5) * N), gz = Math.round((z / S + 0.5) * N);
    if (sdfV[gz * (N + 1) + gx] < 0.02) continue;
    // 가운데는 조금 더, 가장자리는 덜 (체로 뿌린 느낌)
    if (r() > 0.55 + 0.45 * Math.exp(-(x * x + z * z) / (S * S * 0.08))) continue;
    const y = hAt(x, z) + 0.006;
    hp.set([x, y, z, sz * (0.6 + r() * 0.8)], n * 4);
    pp.set(drop ? [x, y + 0.12 + r() * 0.45, z, 0] : [x, y, z, 1], n * 4);
    n++;
  }
  for (let i = n; i < NP; i++) { hp.set([0, -5, 0, 0], i * 4); pp.set([0, -5, 0, 3], i * 4); }
  sgH.value.needsUpdate = true; sgP.value.needsUpdate = true;
  sugarSp.visible = true;
}

// ---------------------------------------------------------------
// 녹는 아이싱: 아이싱 방울이 볼록한 반죽을 따라 흘러내려 가장자리에 고여요
// ---------------------------------------------------------------
const ND = Q.drops;
const drP = instancedArray(new Float32Array(ND * 4), 'vec4'), drV = instancedArray(ND, 'vec4'), drC = instancedArray(new Float32Array(ND * 4), 'vec4');
export const meltStep = Fn(() => {
  const p = drP.element(instanceIndex), v = drV.element(instanceIndex), fi = instanceIndex.toFloat();
  If(p.w.greaterThan(0), () => {
    const e = float(0.035);
    const gx = sampleGrid(hBuf, p.x.add(e), p.z).sub(sampleGrid(hBuf, p.x.sub(e), p.z)).div(e.mul(2));
    const gz = sampleGrid(hBuf, p.x, p.z.add(e)).sub(sampleGrid(hBuf, p.x, p.z.sub(e))).div(e.mul(2));
    const free = stepN(hash(fi.mul(1.91)), uMeltAmt.mul(uMelt));
    v.x.assign(v.x.sub(gx.mul(6).mul(free).mul(uDt)).mul(0.94));
    v.z.assign(v.z.sub(gz.mul(6).mul(free).mul(uDt)).mul(0.94));
    const nx = p.x.add(v.x.mul(uDt)).toVar(), nz = p.z.add(v.z.mul(uDt)).toVar();
    // 가장자리에 닿으면 멈춰서 테두리에 맺혀요 (쟁반으로 흘러내리지 않게)
    If(sampleGrid(dBuf, nx, nz).greaterThan(0.02), () => { p.x.assign(nx); p.z.assign(nz); }).Else(() => { v.assign(vec4(0)); });
    p.y.assign(sampleGrid(hBuf, p.x, p.z).max(0).add(p.w.mul(0.3)));
  });
})().compute(ND);
{
  const m = new THREE.SpriteNodeMaterial();
  const c = drC.toAttribute(), hl = uv().sub(vec2(0.36, 0.64)).length();
  m.positionNode = drP.toAttribute().xyz;
  m.colorNode = mix(c.rgb.mul(0.86), vec3(1), smoothstep(0.32, 0.0, hl).mul(0.5));
  m.scaleNode = drP.toAttribute().w;
  m.maskNode = roundMask;
  m.roughnessNode = float(0.3);
  var dropSp = new THREE.Sprite(m); dropSp.count = ND; dropSp.frustumCulled = false; dropSp.visible = false;
}
export const drops = dropSp;
export function placeDrops() {
  const id = ictx.getImageData(0, 0, TW, TW).data, r = seeded(123), pp = drP.value.array, cc = drC.value.array, S = ck.S;
  pp.fill(0);
  let n = 0, guard = 0;
  while (n < ND && guard++ < ND * 40) {
    const px = (r() * TW) | 0, py = (r() * TW) | 0, k = (py * TW + px) * 4;
    if (id[k + 3] < 140) continue;
    const x = (px / TW - 0.5) * S, z = (py / TW - 0.5) * S;
    const gx = Math.round((x / S + 0.5) * N), gz = Math.round((z / S + 0.5) * N);
    if (sdfV[gz * (N + 1) + gx] < 0.01) continue;
    const w = (GPU ? 0.016 : 0.026) * (0.7 + r() * 0.6);
    pp.set([x, hAt(x, z) + w * 0.3, z, w], n * 4);
    // sRGB → 선형
    const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    cc.set([lin(id[k]), lin(id[k + 1]), lin(id[k + 2]), 1], n * 4);
    n++;
  }
  drP.value.needsUpdate = true; drC.value.needsUpdate = true;
  dropSp.visible = false; // 녹은 방울 입자는 알갱이처럼 보여서 끄고, 녹는 표현은 아이싱 번짐(spreadPass)으로만
}

// ---------------------------------------------------------------
// 쪼갤 때 튀는 부스러기: WebGPU에선 atomic 높이 격자로 서로 위에 쌓여요
// ---------------------------------------------------------------
const NC = Q.crumbs, PG = 96, PR = 2.4;
const cPos = instancedArray(new Float32Array(NC * 4).fill(-20), 'vec4'), cVel = instancedArray(NC, 'vec4');
const pile = Q.pile ? instancedArray(PG * PG, 'uint').toAtomic() : null;
export const crumbU = { top: uniform(0.3), len: uniform(2) };
export const crumbInit = Fn(() => {
  const fi = instanceIndex.toFloat();
  // 갈라진 선 바로 위에서 생겨서, 양옆으로 살짝 굴러 떨어져 쿠키 곁에 자리 잡아요
  cPos.element(instanceIndex).assign(vec4(hash(fi).sub(0.5).mul(0.1), crumbU.top.mul(hash(fi.add(3)).mul(0.5).add(0.45)), hash(fi.add(7)).sub(0.5).mul(crumbU.len), 0));
  const side = select(hash(fi.add(29)).greaterThan(0.5), float(1), float(-1));
  cVel.element(instanceIndex).assign(vec4(side.mul(hash(fi.add(11)).mul(0.45).add(0.12)), hash(fi.add(13)).mul(0.7).add(0.2), hash(fi.add(19)).sub(0.5).mul(0.3), 0));
})().compute(NC);
export const pileClear = pile ? Fn(() => { atomicStore(pile.element(instanceIndex), uint(0)); })().compute(PG * PG) : null;
export const crumbUpdate = Fn(() => {
  const p = cPos.element(instanceIndex), v = cVel.element(instanceIndex);
  If(p.w.equal(0), () => {
    v.y.subAssign(uDt.mul(9));
    p.x.addAssign(v.x.mul(uDt)); p.y.addAssign(v.y.mul(uDt)); p.z.addAssign(v.z.mul(uDt));
    const fl = select(abs(p.x).lessThan(1.65).and(abs(p.z).lessThan(1.65)), float(-0.012), float(-0.07));
    if (pile) {
      const cx = p.x.div(PR * 2).add(0.5).mul(PG).clamp(0, PG - 1).toInt(), cz = p.z.div(PR * 2).add(0.5).mul(PG).clamp(0, PG - 1).toInt();
      const cell = pile.element(cz.mul(PG).add(cx));
      const top = fl.add(atomicLoad(cell).toFloat().mul(0.013));
      If(p.y.lessThan(top).and(v.y.lessThan(0)), () => {
        If(v.y.lessThan(-1.2), () => { p.y.assign(top); v.assign(vec4(v.x.mul(0.45), v.y.abs().mul(0.22), v.z.mul(0.45), 0)); })
          .Else(() => { p.y.assign(top.add(0.006)); p.w.assign(1); atomicAdd(cell, uint(1)).toVar(); });
      });
    } else {
      If(p.y.lessThan(fl), () => {
        If(v.y.lessThan(-1.2), () => { p.y.assign(fl); v.assign(vec4(v.x.mul(0.45), v.y.abs().mul(0.22), v.z.mul(0.45), 0)); })
          .Else(() => { p.y.assign(fl); p.w.assign(1); });
      });
    }
  });
})().compute(NC);
{
  const fi = instanceIndex.toFloat();
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.85 });
  // 크기·모양 제각각 (납작하거나 길쭉한 조각), 색은 속살~겉면 사이
  const size = hash(fi.add(23)).pow(2.0).mul(0.02).add(0.009);
  const stretch = vec3(hash(fi.add(41)).mul(0.9).add(0.6), hash(fi.add(43)).mul(0.5).add(0.45), hash(fi.add(47)).mul(0.9).add(0.6));
  m.positionNode = positionLocal.mul(stretch).mul(size).add(cPos.element(instanceIndex).xyz);
  m.colorNode = mix(color('#e9c48d'), color('#b5733a'), hash(fi.add(53)));
  var crumbMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), m, NC);
  crumbMesh.frustumCulled = false; crumbMesh.castShadow = false; crumbMesh.receiveShadow = true; crumbMesh.visible = false;
  // 주의: 보이지 않아도 그림자 패스에 그려질 수 있어서 쪼갤 때만 castShadow를 켜요
}
export const crumbs = crumbMesh;
