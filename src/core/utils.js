import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { reduceMotion, isTouch } from './env.js';

export const $ = (id) => document.getElementById(id);
export const FONT_ICING = 'Jua, sans-serif';

export function seeded(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
export function cvs(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
// 글자가 들어간 캔버스 텍스처: 웹폰트가 늦게 도착하면 다시 그려요
export function fontTex(c, draw) {
  draw(c.getContext('2d')); const t = tex(c);
  document.fonts?.addEventListener?.('loadingdone', () => { draw(c.getContext('2d')); t.needsUpdate = true; });
  return t;
}
export function tex(c, srgb = true) { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }
export function softTex(inner, outer, size = 128) {
  const c = cvs(size), g = c.getContext('2d'), r = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  r.addColorStop(0, inner); r.addColorStop(1, outer); g.fillStyle = r; g.fillRect(0, 0, size, size); return tex(c);
}
// 같은 그룹 안에서 같은 재질을 쓰는 정적 메시를 하나로 합쳐요 (그리기 호출 수 절약)
export function mergeChildren(g) {
  const by = new Map();
  for (const c of g.children) {
    if (!c.isMesh || c.isInstancedMesh || c.isSkinnedMesh || c.material.transparent || c.userData.noMerge || c.children.length) continue;
    const k = c.material.uuid + (c.castShadow ? 's' : '') + (c.renderOrder || 0); if (!by.has(k)) by.set(k, []); by.get(k).push(c);
  }
  for (const list of by.values()) {
    if (list.length < 2) continue;
    const geos = list.map((m) => { m.updateMatrix(); const ge = m.geometry.clone(); ge.applyMatrix4(m.matrix); for (const n of Object.keys(ge.attributes)) if (!['position', 'normal', 'uv'].includes(n)) ge.deleteAttribute(n); return ge; });
    if (geos.some((x) => !x.index) && geos.some((x) => x.index)) continue;
    if (geos.some((x) => !x.attributes.uv) && geos.some((x) => x.attributes.uv)) geos.forEach((x) => x.deleteAttribute('uv'));
    const merged = mergeGeometries(geos, false); if (!merged) continue;
    const m = new THREE.Mesh(merged, list[0].material); m.castShadow = list[0].castShadow; m.receiveShadow = list[0].receiveShadow;
    m.userData = { ...list[0].userData };
    list.forEach((x) => g.remove(x)); g.add(m);
  }
}
export function mesh(geo, mat, parent, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = shadow; if (parent) parent.add(m); return m;
}
export const rbox = (w, h, d, r = 0.08, seg = 4) => new RoundedBoxGeometry(w, h, d, isTouch ? Math.min(2,seg) : seg, Math.min(r, w / 2, h / 2, d / 2));
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- 트윈 ----------
export const ease = (k) => k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2; // cubic in-out
export const easeOut = (k) => 1 - (1 - k) ** 3;
export const easeIn = (k) => k * k * k;
export const back = (k) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2;
const tweens = [];
export function tween(dur, fn) {
  return new Promise((res) => tweens.push({ t0: performance.now(), dur: reduceMotion ? Math.min(dur, 120) : dur, fn, res }));
}
export const wait = (ms) => tween(ms, () => {});
export function tickTweens(now) {
  for (let i = tweens.length - 1; i >= 0; i--) {
    const w = tweens[i], k = Math.min(1, (now - w.t0) / w.dur);
    w.fn(k); if (k >= 1) { tweens.splice(i, 1); w.res(); }
  }
}
export function toast(msg, ms = 2200) {
  const t = $('toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), ms);
}
