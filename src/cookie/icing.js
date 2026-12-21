import * as THREE from 'three/webgpu';
import { cvs, tex, FONT_ICING } from '../core/utils.js';

// 아이싱은 1024px 캔버스에 그리고, 셰이더가 색·두께·광택으로 바꿔요.
export const TW = 1024;
// 색 순서(인덱스)는 공유 링크와 호환되도록 고정: 0 초코, 1 레드, 2 아이보리, 3 그린, 4 골드
export const INKS = [['초코', '#4f2a1a'], ['크랜베리', '#b02a32'], ['아이보리', '#fbf6ec'], ['포레스트', '#2f6a3b'], ['골드', '#d6a84a']];
export const BRUSHES = [14, 26, 44];

export const ink = cvs(TW), ictx = ink.getContext('2d', { willReadFrequently: true });
export const inkT = tex(ink); inkT.anisotropy = 4;
inkT.generateMipmaps = false;
inkT.minFilter = THREE.LinearFilter;
// 두께(둥근 단면)용 살짝 흐린 알파, 접촉 그림자용 넓게 흐린 알파
const BW = 512;
const blurC = cvs(BW), blurX = blurC.getContext('2d'), wideC = cvs(BW), wideX = wideC.getContext('2d');
export const inkBlurT = tex(blurC, false), inkWideT = tex(wideC, false);
const hasFilter = 'filter' in blurX;

export const st = { ink: 2, brush: BRUSHES[1], ops: [], undo: [] };

export function clearInk() { ictx.clearRect(0, 0, TW, TW); st.undo.length = 0; st.ops = []; }
export function seg(a, b, col, w) {
  ictx.lineCap = 'round'; ictx.lineJoin = 'round'; ictx.globalAlpha = 1;
  ictx.strokeStyle = col; ictx.lineWidth = w;
  ictx.beginPath(); ictx.moveTo(a[0], a[1]); ictx.lineTo(b[0], b[1]); ictx.stroke();
}
export function strokePath(p, col, w) {
  seg([p[0], p[1]], [p[0] + 0.1, p[1]], col, w);
  if (p.length < 4) return;
  ictx.lineCap = 'round'; ictx.lineJoin = 'round'; ictx.strokeStyle = col; ictx.lineWidth = w;
  ictx.beginPath(); ictx.moveTo(p[0], p[1]);
  for (let j = 2; j + 1 < p.length; j += 2) ictx.lineTo(p[j], p[j + 1]);
  ictx.stroke();
}
export async function drawText(str, col, frame, S) {
  try { await document.fonts.load('40px Jua'); } catch (e) { /* 폰트 없이도 그려요 */ }
  const maxW = frame.w / S * TW * 0.58, maxH = frame.h / S * TW * 0.42;
  let size = 140, lines = [];
  for (; size > 28; size -= 6) {
    ictx.font = `${size}px ${FONT_ICING}`; lines = []; let cur = '';
    for (const ch of str) { if (ictx.measureText(cur + ch).width > maxW && cur) { lines.push(cur); cur = ch.trim() ? ch : ''; } else cur += ch; }
    if (cur) lines.push(cur);
    if (lines.length * size * 1.08 <= maxH) break;
  }
  ictx.textAlign = 'center'; ictx.textBaseline = 'middle'; ictx.lineJoin = 'round'; ictx.globalAlpha = 1;
  const lh = size * 1.08, top = TW / 2 - (lines.length - 1) * lh / 2;
  lines.forEach((l, i) => {
    const y = top + i * lh;
    ictx.strokeStyle = col; ictx.lineWidth = size * 0.16; ictx.strokeText(l, TW / 2, y);
    ictx.fillStyle = col; ictx.fillText(l, TW / 2, y);
  });
}
export async function replay(list, frame, S) {
  ictx.clearRect(0, 0, TW, TW);
  for (const o of list) {
    if (o.t === 'clr') ictx.clearRect(0, 0, TW, TW);
    else if (o.t === 's') strokePath(o.p, INKS[o.c][1], o.w);
    else if (o.t === 'x') await drawText(o.s, INKS[o.c][1], frame, S);
  }
}
export function snapshot() { st.undo.push({ img: ictx.getImageData(0, 0, TW, TW), n: st.ops.length }); if (st.undo.length > 12) st.undo.shift(); }
export function undo() { const u = st.undo.pop(); if (!u) return false; ictx.putImageData(u.img, 0, 0); st.ops.length = u.n; return true; }

// 굽는 동안 아이싱이 살짝 퍼져요
export function spreadPass(r) {
  const tmp = cvs(TW), tg = tmp.getContext('2d'); tg.drawImage(ink, 0, 0);
  ictx.globalAlpha = 0.3;
  for (let a = 0; a < 8; a++) ictx.drawImage(tmp, Math.cos(a * Math.PI / 4) * r, Math.sin(a * Math.PI / 4) * r);
  ictx.globalAlpha = 1;
}

// 선을 그린 뒤 점을 줄여 공유 링크를 짧게 (눈에 안 보이는 1px 이하 차이)
export function simplify(p, tol = 1.2) {
  const n = p.length / 2; if (n < 3) return p;
  const keep = new Uint8Array(n); keep[0] = keep[n - 1] = 1;
  const stack = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); let md = 0, mi = -1;
    const ax = p[a * 2], ay = p[a * 2 + 1], bx = p[b * 2], by = p[b * 2 + 1], L = Math.hypot(bx - ax, by - ay) || 1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs((bx - ax) * (ay - p[i * 2 + 1]) - (ax - p[i * 2]) * (by - ay)) / L; if (d > md) { md = d; mi = i; } }
    if (md > tol) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
  }
  const out = []; for (let i = 0; i < n; i++) if (keep[i]) out.push(p[i * 2], p[i * 2 + 1]);
  return out;
}

function blurInto(c, x, px) {
  x.clearRect(0, 0, BW, BW);
  if (hasFilter) { x.filter = `blur(${px}px)`; x.drawImage(ink, 0, 0, BW, BW); x.filter = 'none'; }
  else { // 필터가 없는 브라우저: 작게 줄였다 키워서 흐리게
    const s = Math.max(16, BW / (px * 1.6) | 0), t = cvs(s), tx = t.getContext('2d');
    tx.drawImage(ink, 0, 0, s, s); x.imageSmoothingQuality = 'high'; x.drawImage(t, 0, 0, BW, BW);
  }
}
export function refreshInk() {
  inkT.needsUpdate = true;
  blurInto(blurC, blurX, 2.2); inkBlurT.needsUpdate = true;
  blurInto(wideC, wideX, 7); inkWideT.needsUpdate = true;
}
inkT.wrapS = inkT.wrapT = inkBlurT.wrapS = inkBlurT.wrapT = inkWideT.wrapS = inkWideT.wrapT = THREE.ClampToEdgeWrapping;
