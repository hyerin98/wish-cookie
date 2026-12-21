import * as THREE from 'three/webgpu';
import { cvs, tex, FONT_ICING } from '../core/utils.js';

// 아이싱은 1024px 캔버스에 그리고, 셰이더가 색·두께·광택으로 바꿔요.
export const TW = 1024;
// 색 순서(인덱스)는 공유 링크와 호환되도록 고정: 0 초코, 1 레드, 2 아이보리, 3 그린, 4 골드
export const INKS = [['초코', '#4f2a1a'], ['크랜베리', '#b02a32'], ['아이보리', '#fbf6ec'], ['포레스트', '#2f6a3b'], ['골드', '#d6a84a']];
export const BRUSHES = [14, 26, 44];

export const ink = cvs(TW), ictx = ink.getContext('2d', { willReadFrequently: true });
export const inkT = tex(ink); inkT.anisotropy = 8;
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
// 글자는 쿠키 모양 안쪽에 '통째로 들어가는' 가장 큰 크기·자리를 찾아서 올려요.
// sdfAt(px, py): 아이싱 캔버스 좌표의 쿠키 안쪽 거리(월드 단위, 바깥은 음수). 없으면 예전처럼 가운데 고정 크기
export function fitText(str, frame, S, sdfAt) {
  const chars = [...str];
  // 줄 나누기 후보: 1줄 / 2줄 / 3줄 (띄어쓰기가 있으면 거기서)
  const splits = (n) => {
    if (n === 1) return [str];
    const words = str.split(/\s+/).filter(Boolean);
    if (words.length >= n) {
      const out = [], per = Math.ceil(words.length / n);
      for (let i = 0; i < words.length; i += per) out.push(words.slice(i, i + per).join(' '));
      return out;
    }
    if (chars.length < n) return null;
    const out = [], per = Math.ceil(chars.length / n);
    for (let i = 0; i < chars.length; i += per) out.push(chars.slice(i, i + per).join('').trim());
    return out;
  };
  const px2w = S / TW;
  const fx0 = TW / 2 - frame.w / S * TW / 2, fx1 = TW / 2 + frame.w / S * TW / 2;
  const fy0 = TW / 2 - frame.h / S * TW / 2, fy1 = TW / 2 + frame.h / S * TW / 2;
  // 후보 중심점: 모양 가운데에서 가까운 순
  const cands = [];
  for (let j = 0; j <= 28; j++) for (let i = 0; i <= 20; i++) {
    const x = fx0 + (fx1 - fx0) * (0.15 + 0.7 * i / 20), y = fy0 + (fy1 - fy0) * (0.12 + 0.76 * j / 28);
    cands.push([x, y, Math.hypot(x - TW / 2, (y - TW / 2) * 1.3)]);
  }
  cands.sort((a, b) => a[2] - b[2]);
  let best = null;
  const spaced = /\s/.test(str.trim());
  // 띄어쓰기 없는 단어를 억지로 자르는 건 훨씬 커질 때만 (예: 진저맨 몸통에 세로로 "사/랑/해")
  const penalty = (n) => (n === 1 || spaced ? 1 : 0.8);
  const ns = [1, 2, 3]; if (!spaced && chars.length <= 5 && chars.length > 3) ns.push(chars.length);
  for (const n of ns) {
    const lines = splits(n); if (!lines) continue;
    for (let size = 170; size >= 30; size -= 6) {
      if (best && size * penalty(n) <= best.score) break;
      ictx.font = `700 ${size}px ${FONT_ICING}`;
      ictx.letterSpacing = (size * 0.08).toFixed(1) + 'px';
      const ws = lines.map((l) => ictx.measureText(l).width + size * 0.05), lh = size * 1.18;
      const H = lines.length * lh;
      const margin = 0.035 + size * px2w * 0.05; // 테두리 경사면에 걸치지 않게 살짝 안쪽으로
      const fits = (cx, cy) => {
        if (!sdfAt) return Math.max(...ws) <= frame.w / S * TW * 0.58 && H <= frame.h / S * TW * 0.42;
        for (let k = 0; k < lines.length; k++) {
          const w = ws[k], y0 = cy - H / 2 + k * lh, y1 = y0 + lh * 0.92;
          for (let a = 0; a <= 6; a++) for (let b = 0; b <= 3; b++) {
            if (sdfAt(cx - w / 2 + w * a / 6, y0 + (y1 - y0) * b / 3) < margin) return false;
          }
        }
        return true;
      };
      const hit = sdfAt ? cands.find(([x, y]) => fits(x, y)) : (fits(TW / 2, TW / 2) ? [TW / 2, TW / 2] : null);
      if (hit) { best = { size, lines, cx: hit[0], cy: hit[1], score: size * penalty(n) }; break; }
    }
  }
  return best;
}
export async function drawText(str, col, frame, S, sdfAt) {
  try { await document.fonts.load('700 40px Gaegu'); } catch (e) { /* 폰트 없이도 그려요 */ }
  const f = fitText(str, frame, S, sdfAt) || { size: 30, lines: [str], cx: TW / 2, cy: TW / 2 };
  const { size, lines } = f;
  ictx.font = `700 ${size}px ${FONT_ICING}`;
  ictx.textAlign = 'center'; ictx.textBaseline = 'middle'; ictx.lineJoin = 'round'; ictx.globalAlpha = 1;
  // 획끼리 뭉치지 않게: 테두리 덧칠은 아주 얇게, 글자·줄 간격은 넉넉히 (아이싱은 굽거나 볼록해지면서 조금 퍼져요)
  ictx.letterSpacing = (size * 0.08).toFixed(1) + 'px';
  const lh = size * 1.18, top = f.cy - (lines.length - 1) * lh / 2;
  lines.forEach((l, i) => {
    const y = top + i * lh;
    ictx.strokeStyle = col; ictx.lineWidth = size * 0.035; ictx.strokeText(l, f.cx, y);
    ictx.fillStyle = col; ictx.fillText(l, f.cx, y);
  });
  ictx.letterSpacing = '0px';
}
export async function replay(list, frame, S, sdfAt) {
  ictx.clearRect(0, 0, TW, TW);
  for (const o of list) {
    if (o.t === 'clr') ictx.clearRect(0, 0, TW, TW);
    else if (o.t === 's') strokePath(o.p, INKS[o.c][1], o.w);
    else if (o.t === 'x') await drawText(o.s, INKS[o.c][1], frame, S, sdfAt);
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
