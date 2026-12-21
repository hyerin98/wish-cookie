import { SHAPES } from '../cookie/shapes.js';
import { TW } from '../cookie/icing.js';

// 서버 없이 쿠키 데이터를 링크 #c= 뒤에 압축해서 담아요.
//  z + base64url(deflate-raw(JSON))  /  압축을 못 하는 브라우저는 j + base64url(JSON)
const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode(...u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = (s) => { const b = atob(s.replace(/-/g, '+').replace(/_/g, '/')); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };

export async function encode(obj) {
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  if ('CompressionStream' in window) {
    const buf = await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer();
    return 'z' + b64(new Uint8Array(buf));
  }
  return 'j' + b64(raw);
}
export async function decode(s) {
  if (!/^[zj][A-Za-z0-9_-]+$/.test(s) || s.length > 60000) throw new Error('bad link');
  let raw = unb64(s.slice(1));
  if (s[0] === 'z') raw = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
  return clean(JSON.parse(new TextDecoder().decode(raw)));
}
// 링크로 들어온 값은 전부 믿지 않고 범위·길이를 잘라서 써요 (화면엔 textContent로만 출력)
export function clean(d) {
  if (!d || typeof d !== 'object') throw new Error('bad data');
  const str = (v, n) => typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f]/g, '').slice(0, n) : '';
  const num = (v, lo, hi) => Math.min(hi, Math.max(lo, Number(v) || 0));
  const out = { s: (typeof d.s === 'string' && (SHAPES[d.s] || d.s === 'free')) ? d.s : 'person', m: str(d.m, 120), to: str(d.to, 16), fr: str(d.fr, 16), o: [] };
  if (out.s === 'free') { if (!Array.isArray(d.f) || d.f.length < 6) out.s = 'person'; else out.f = d.f.slice(0, 80).map((p) => [num(p && p[0], -3, 3), num(p && p[1], -3, 3)]); }
  for (const o of (Array.isArray(d.o) ? d.o : []).slice(0, 400)) {
    if (!o) continue;
    if (o.t === 'clr') out.o.push({ t: 'clr' });
    else if (o.t === 's' && Array.isArray(o.p) && o.p.length >= 2) out.o.push({ t: 's', c: num(o.c, 0, 4) | 0, w: num(o.w, 4, 60), p: o.p.slice(0, 4000).map((v) => Math.round(num(v, 0, TW))) });
    else if (o.t === 'x') out.o.push({ t: 'x', c: num(o.c, 0, 4) | 0, s: str(o.s, 40) });
  }
  return out;
}
export const LINK_WARN = 7000; // 이보다 길면 일부 메신저에서 잘릴 수 있어요
