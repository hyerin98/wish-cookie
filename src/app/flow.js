import { decorate } from '../cookie/recipes.js';
import { play } from '../ui/chimes.js';
import * as THREE from 'three/webgpu';
import { $, cvs, tex, tween, wait, ease, easeOut, easeIn, back, toast, mesh, seeded } from '../core/utils.js';
import { renderer, scene, camera, canvas, GPU } from '../core/renderer.js';
import { U } from '../core/params.js';
import { reduceMotion } from '../core/env.js';
import { SHAPES, SHAPE_KEYS, shapeSVG } from '../cookie/shapes.js';
import { cookie, halves, ck, buildCookie, updateHeights, refresh, measure, pushGrids, topY, setContactShadow, hAt, sdfAt } from '../cookie/cookie.js';
import { INKS, BRUSHES, TW, st, seg, strokePath, drawText, replay, snapshot, undo, spreadPass, simplify, ictx, inkT } from '../cookie/icing.js';
import { uDt, uBlowAcc, uBlowPow, uMelt, uMeltAmt } from '../fx/grids.js';
import { steam, steamU, steamUpdate, sugar, placeSugar, sugarStep, drops, placeDrops, meltStep, crumbs, crumbInit, crumbUpdate, pileClear, crumbU } from '../fx/particles.js';
import { tray, cookieMount } from '../scene/tray.js';
import { oven, door, ovenHeat, OY, RACK, TZ } from '../scene/oven.js';
import { view, rig } from '../scene/camera.js';
import { encode, decode, clean, LINK_WARN } from './share.js';
import { startMic, stopMic, micBlow, micState, micSupported } from './mic.js';
import { layout } from './layout.js';
import { I } from '../ui/icons.js';
import { A, B, bakers, say, cheer, wave, clap, hop, placeOnTray, placeAtOven, tapBaker, hush, fitTray, updateBakers, trayTarget, OVEN_SPOT, CARRY, faceTray } from '../scene/bakers.js';
import { TABLE_Y } from '../scene/kitchen.js';

cookie.position.y = -0.024; cookieMount.add(cookie);
cookie.add(sugar, drops); tray.add(crumbs); scene.add(steam);

const flow = $('flow'), panel = $('panel'), header = document.querySelector('.top');
export const S = { step: 'boot', mode: 'send', shapeKey: 'wish', letter: { m: '', to: '', fr: '' }, link: '', data: null, previewing: false, heat: 0, steamOn: 0, held: false, blowPow: 0, dirty: false };

const setTitle = (s) => { $('title').textContent = s; };
const setStatus = (s) => { $('status').textContent = s; };
function steps(n) { $('steps').innerHTML = S.mode === 'send' && n ? [1, 2, 3, 4].map((i) => `<i class="${i <= n ? 'on' : ''}"></i>`).join('') : ''; }
function busy(b) { panel.classList.toggle('busy', b); layout(); }
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- 쪽지 (3D 종이) ----------
const slipC = cvs(1024, 320), slipT = tex(slipC); slipT.anisotropy = 8;
const slipGeo = new THREE.PlaneGeometry(1.9, 0.6, 24, 1);
{ const pa = slipGeo.attributes.position; for (let i = 0; i < pa.count; i++) { const x = pa.getX(i); pa.setZ(i, Math.cos(x * 1.4) * 0.05 - 0.05); } slipGeo.computeVertexNormals(); }
const slip = mesh(slipGeo, new THREE.MeshStandardMaterial({ map: slipT, roughness: 0.85, side: THREE.DoubleSide }), tray);
slip.visible = false;
async function paintSlip(msg) {
  try { await Promise.all([document.fonts.load('700 40px Gaegu'), document.fonts.load('600 34px Fredoka')]); } catch (e) { /* 기본 글꼴 */ }
  const g = slipC.getContext('2d'); g.textBaseline='alphabetic';
  g.fillStyle = '#fbf6ea'; g.fillRect(0, 0, 1024, 320);
  const r = seeded(3); for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(140,110,70,${r() * 0.05})`; g.fillRect(r() * 1024, r() * 320, 2, 1); }
  g.save();
  g.strokeStyle='#bf463b';g.lineWidth=7;g.setLineDash([25,14]);g.strokeRect(15,15,994,290);g.restore();
  g.strokeStyle = 'rgba(142,36,48,.18)'; g.lineWidth = 2; g.beginPath(); g.moveTo(60, 236); g.lineTo(964, 236); g.stroke();
  g.fillStyle = '#8e2430'; g.font = '600 34px Fredoka, Jua, sans-serif'; g.textAlign = 'center'; g.fillText('✦   Wish Cookie   ✦', 512, 80);
  g.fillStyle = '#2e211b'; g.textBaseline = 'middle';
  let size = 76; const t = msg.length > 26 ? msg.slice(0, 25) + '…' : msg;
  size = 84; g.font = `700 ${size}px Gaegu, Jua, sans-serif`;
  while (g.measureText(t).width > 900 && size > 30) { size -= 4; g.font = `700 ${size}px Gaegu, Jua, sans-serif`; }
  g.fillText(t, 512, 168); slipT.needsUpdate = true;
}

// ---------- 아이싱 그리기 (쿠키 위를 직접) ----------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
// 쿠키 높이맵을 따라 광선을 행진시켜 닿는 점을 찾아요.
// (3만 개 삼각형 메시에 레이캐스트하는 것보다 수십 배 가벼워서 빠르게 그려도 끊기지 않아요)
const invM = new THREE.Matrix4(), lr = new THREE.Ray(), hp = new THREE.Vector3();
function hitCookie(e) {
  const r = canvas.getBoundingClientRect();
  ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  cookie.updateWorldMatrix(true, false); invM.copy(cookie.matrixWorld).invert();
  lr.copy(ray.ray).applyMatrix4(invM); lr.direction.normalize();
  const o = lr.origin, d = lr.direction, S = ck.S;
  if (d.y >= -1e-4) return null;
  let t0 = (0.7 - o.y) / d.y, t1 = (-0.06 - o.y) / d.y; t0 = Math.max(0, t0);
  const above = (t) => { lr.at(t, hp); return Math.abs(hp.x) > S / 2 || Math.abs(hp.z) > S / 2 || hp.y > hAt(hp.x, hp.z); };
  const n = 96, dt = (t1 - t0) / n; let a = t0, found = false;
  for (let i = 1; i <= n; i++) { const b = t0 + dt * i; if (!above(b)) { found = true; t1 = b; break; } a = b; }
  if (!found) return null;
  for (let i = 0; i < 8; i++) { const m = (a + t1) / 2; if (above(m)) a = m; else t1 = m; }
  lr.at(t1, hp);
  if (Math.abs(hp.x) > S / 2 || Math.abs(hp.z) > S / 2 || sdfAt(hp.x, hp.z) <= 0) return null;
  return { uv: { x: hp.x / S + 0.5, y: 0.5 - hp.z / S }, point: hp };
}
let drawing = false, last = null, curOp = null;
canvas.addEventListener('pointerdown', (e) => {
  if (S.step === 'crack') { if (hitCookie(e)) crack(); else tapBaker(e); return; }
  if (S.step !== 'write') { if (!panel.classList.contains('busy')) tapBaker(e); return; }
  const h = hitCookie(e); if (!h) { tapBaker(e); return; }
  e.preventDefault();
  const p = [Math.round(h.uv.x * TW), Math.round((1 - h.uv.y) * TW)];
  snapshot(); curOp = { t: 's', c: st.ink, w: st.brush, p: [...p] }; st.ops.push(curOp);
  seg(p, [p[0] + 0.1, p[1]], INKS[st.ink][1], st.brush);
  drawing = true; last = p; S.dirty = true; canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', (e) => {
  if (!drawing) return;
  // 빠르게 그려도 끊기지 않도록 합쳐진 이벤트까지 모두 사용
  const evs = e.getCoalescedEvents?.() || [e];
  for (const ev of (evs.length ? evs : [e])) {
    const h = hitCookie(ev); if (!h) continue;
    const p = [Math.round(h.uv.x * TW), Math.round((1 - h.uv.y) * TW)];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 3) continue;
    seg(last, p, INKS[st.ink][1], st.brush); curOp.p.push(...p); last = p; S.dirty = true;
  }
});
function endDraw() {
  if (!drawing) return; drawing = false; S.dirty=false;
  curOp.p = simplify(curOp.p);
  refresh(); meter();
  if (!S.praised && st.ops.length >= 2) { S.praised = true; say(B, '우와, 솜씨 좋다!', 1800); cheer(B, 700); }
}
canvas.addEventListener('pointerup', endDraw); canvas.addEventListener('pointercancel', endDraw);

// ---------- 직접 모양 그리기 ----------
const dc = $('draw'), dctx = dc.getContext('2d');
let dpts = [], dActive = false;
function closeDrawing() {
  dActive = false; dc.style.display = 'none'; $('cancelShape').hidden=true;
}
$('cancelShape').onclick=()=>{closeDrawing();show('shape')};
dc.addEventListener('pointercancel',()=>{dActive=false});
function startFree() {
  hush();
  $('cancelShape').hidden=false;
  busy(true); setTitle('쿠키 모양 그리기'); setStatus('한 번에 쭉 그리고 손을 떼면 반죽이 돼요');
  const px = Math.min(devicePixelRatio, 2);
  dc.style.display = 'block';
  const rr = dc.getBoundingClientRect();
  dc.width = rr.width * px; dc.height = rr.height * px; dctx.setTransform(px, 0, 0, px, 0, 0); dpts = [];
}
const local = (e) => { const r = dc.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
dc.addEventListener('pointerdown', (e) => { dActive = true; dpts = [local(e)]; dctx.clearRect(0, 0, dc.width, dc.height); dc.setPointerCapture(e.pointerId); });
dc.addEventListener('pointermove', (e) => {
  if (!dActive) return;
  const l = dpts[dpts.length - 1], p = local(e); if (Math.hypot(p[0] - l[0], p[1] - l[1]) < 4) return;
  dpts.push(p);
  dctx.lineCap = 'round'; dctx.strokeStyle = '#ead19a'; dctx.lineWidth = 5;
  dctx.beginPath(); dctx.moveTo(l[0], l[1]); dctx.lineTo(p[0], p[1]); dctx.stroke();
});
dc.addEventListener('pointerup', () => {
  if (!dActive) return; dActive = false;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  dpts.forEach(([x, y]) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); });
  if (dpts.length < 12 || Math.max(x1 - x0, y1 - y0) < 60) { setStatus('조금 더 크게 그려볼까요?'); return; }
  const Ls = [0]; for (let i = 1; i < dpts.length; i++) Ls.push(Ls[i - 1] + Math.hypot(dpts[i][0] - dpts[i - 1][0], dpts[i][1] - dpts[i - 1][1]));
  const tot = Ls[Ls.length - 1], out = []; let j = 0;
  const s = 2.7 / Math.max(x1 - x0, y1 - y0), mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  for (let k = 0; k < 40; k++) { const want = tot * k / 40; while (Ls[j + 1] < want) j++; const [x, y] = dpts[j]; out.push([+((x - mx) * s).toFixed(2), +(-(y - my) * s).toFixed(2)]); }
  closeDrawing();
  S.shapeKey = 'free'; SHAPES.free = ['나만의', out]; makeDough(); show('shape');
});

// ---------- 화면 ----------
function makeDough() {
  buildCookie(SHAPES[S.shapeKey][1]);
  if (S.shapeKey !== 'free') decorate(S.shapeKey);
  fitTray(ck.frame.w);
  sugar.visible = false; drops.visible = false; U.sugar.value = 0;
  cookie.scale.setScalar(0.6);
  tween(620, (k) => cookie.scale.setScalar(0.6 + 0.4 * back(k)));
}
function meter() {
  const c = measure(), b = $('cov'); if (!b) return;
  b.style.width = Math.min(100, c / 0.4 * 100) + '%';
  b.classList.toggle('hot', c > 0.46);
  $('warn').textContent = c > 0.46 ? '아이싱이 두툼해요. 지우면 반죽이 더 잘 보여요' : c > 0.04 ? '직접 그리거나 장식을 골라 보세요' : '반죽 위에 손가락으로 그려 보세요';
}
function cookieName() { return (ck.coverage > 0.46 ? '통통한 ' : '') + SHAPES[S.shapeKey][0] + ' 쿠키 완성'; }
function doneMsg() {
  if (ck.coverage > 0.46) return '소원만큼 도톰하게 부풀었어요.';
  if (ck.coverage > 0.06) return '편지는 쿠키를 쪼개면 나와요.';
  if (ck.coverage > 0) return '노릇노릇 잘 구워졌어요.';
  return '꾸밈 없이 담백한 쿠키. 마음은 쪽지에 담았죠?';
}

export function show(s) {
  dispatchEvent(new Event('wc:step'));
  const prev = S.step;
  hush();
  $('app').dataset.step = s;
  if (S.ready) play(({shape:[74],write:[76,79],letter:[79,83],sent:[76,79,83],cool:[84,79],crack:[88],letterOpen:[76,79,83,86,91]})[s] || []);
  S.step = s; panel.scrollTop=0; busy(false); canvas.classList.toggle('pen', s === 'write');
  talk(s, prev); canvas.classList.toggle('tap', s === 'crack');
  header.classList.remove('hide');
  if (s === 'shape') {
    view('shape'); steps(1); setTitle('어떤 쿠키를 구울까요?'); setStatus('');
    const btn = (k) => `<button class="shape${k === S.shapeKey ? ' on' : ''}" data-k="${k}" aria-label="${SHAPES[k][0]}">${shapeSVG(SHAPES[k][1])}</button>`;
    const freeSel = S.shapeKey === 'free';
    flow.innerHTML = `<div class="shapes" style="grid-template-columns:repeat(${SHAPE_KEYS.length + 1},1fr)">${SHAPE_KEYS.map(btn).join('')}
      <button class="shape free${freeSel ? ' on' : ''}" id="free" aria-label="직접 그리기">${freeSel ? shapeSVG(SHAPES.free[1]) : I.pen}</button></div>
      <p class="shape-name">${esc(SHAPES[S.shapeKey][0])} 쿠키</p>
      <button class="btn main wide" id="next">아이싱으로 꾸미기</button>`;
    flow.querySelectorAll('[data-k]').forEach((b) => b.onclick = () => { if (S.shapeKey === b.dataset.k) return; S.shapeKey = b.dataset.k; makeDough(); show('shape'); });
    $('free').onclick = startFree;
    $('next').onclick = () => show('write');
  } else if (s === 'write') {
    view('write'); steps(2); setTitle('달콤한 아이싱을 그려요'); setStatus('');
    flow.innerHTML = `<div class="tools"><div class="swatches">${INKS.map(([n, c], i) => `<button class="sw${i === st.ink ? ' on' : ''}" data-c="${i}" style="background:${c}" aria-label="${n} 아이싱" title="${n}"></button>`).join('')}</div>
      <div class="sizes">${BRUSHES.map((w, i) => `<button class="chip${w === st.brush ? ' on' : ''}" data-b="${w}" aria-label="${['가늘게', '보통', '굵게'][i]}"><i style="width:${6 + i * 4}px;height:${6 + i * 4}px"></i></button>`).join('')}</div></div>
      <div class="field-row"><input type="text" id="word" maxlength="24" placeholder="글자 올리기 (예: Merry X-mas)" aria-label="쿠키에 올릴 글자"><button class="btn icon" id="addt" aria-label="글자 올리기">${I.text}</button></div>
      <div class="meter"><span>아이싱</span><div class="bar"><i id="cov"></i></div><button class="btn icon ghost" id="undo" aria-label="되돌리기">${I.undo}</button><button class="btn icon ghost" id="clr" aria-label="다 지우기">${I.trash}</button></div>
      <p class="hint" id="warn"></p>
      <div class="row"><button class="btn ghost icon" id="prev" aria-label="모양 다시 고르기">${I.back}</button><button class="btn main" id="next">속에 넣을 쪽지 쓰기</button></div>`;
    flow.querySelectorAll('[data-c]').forEach((b) => b.onclick = () => { st.ink = +b.dataset.c; flow.querySelectorAll('[data-c]').forEach((x) => x.classList.toggle('on', x === b)); });
    flow.querySelectorAll('[data-b]').forEach((b) => b.onclick = () => { st.brush = +b.dataset.b; flow.querySelectorAll('[data-b]').forEach((x) => x.classList.toggle('on', x === b)); });
    $('addt').onclick = async () => {
      const v = $('word').value.trim(); if (!v) return; $('word').value = '';
      snapshot(); st.ops.push({ t: 'x', c: st.ink, s: v });
      await drawText(v, INKS[st.ink][1], ck.frame, ck.S); refresh(); meter();
    };
    $('word').parentElement.insertAdjacentHTML('beforebegin','<div class="recipes"><button id="scarf">♥ 빨간 목도리</button><button id="wink">✦ 윙크</button><button id="flake">❄ 눈꽃</button></div>');
    if(S.shapeKey==='tree'||S.shapeKey==='person') $('scarf').textContent='✦ 크리스마스';
    if(S.shapeKey==='tree') $('wink').hidden=true;
    ['scarf','wink','flake'].forEach((id,i)=>$(id).onclick=()=>{
      decorate(S.shapeKey,i,true); meter(); play([76,83+i]);
    });
    $('word').onkeydown = (e) => { if (e.key === 'Enter') $('addt').click(); };
    $('undo').onclick = () => { if (undo()) { refresh(); meter(); } };
    $('clr').onclick = () => { snapshot(); st.ops.push({ t: 'clr' }); ictx.clearRect(0, 0, TW, TW); refresh(); meter(); };
    $('prev').onclick = () => show('shape');
    $('next').onclick = () => show('letter');
    meter();
  } else if (s === 'letter') {
    view('letter'); steps(3); setTitle('어떤 마음을 담을까요?'); setStatus('받는 사람이 쿠키를 쪼개야 볼 수 있어요');
    flow.innerHTML = `<label class="f">소원 쪽지<textarea id="msg" maxlength="120" placeholder="올해도 고마웠어. 내년엔 같이 여행 가자!"></textarea></label><span class="count" id="cnt">0 / 120</span>
      <div class="row"><label class="f">받는 사람<input type="text" id="to" maxlength="16" placeholder="이름"></label><label class="f">보내는 사람<input type="text" id="fr" maxlength="16" placeholder="이름"></label></div>
      <div class="row"><button class="btn ghost icon" id="prev" aria-label="꾸미기로 돌아가기">${I.back}</button><button class="btn main" id="bake">오븐에 넣고 굽기</button></div>`;
    $('cnt').insertAdjacentHTML('afterend', '<button class="suggest" type="button" id="suggest">✦ 첫눈 쪽지 추천받기</button>');
    const wishes = ['내년에도 첫눈 오면 나랑 제일 먼저 걷자.', '눈 쌓인 골목에 우리 발자국 두 줄을 남기자.', '첫눈이 오자마자 네 생각부터 났어. 이번 겨울엔 자주 보자.', '붕어빵 두 개 사서 하나씩 나눠 먹자. 따뜻할 때 만나자!'];
    let index = 0, draft = '';
    $('suggest').onclick = () => {
      if (!index) draft = $('msg').value;
      $('msg').value = wishes[index++] ?? draft;
      if (index > wishes.length) index = 0;
      $('suggest').textContent = index === wishes.length ? '내가 쓰던 쪽지로 돌아가기' : '✦ 다른 쪽지 보기';
      cnt();
    };
    $('msg').addEventListener('input', () => { index = 0; $('suggest').textContent = '✦ 첫눈 쪽지 추천받기'; });
    $('msg').value = S.letter.m; $('to').value = S.letter.to; $('fr').value = S.letter.fr;
    const cnt = () => { $('cnt').textContent = `${$('msg').value.length} / 120`; }; cnt(); $('msg').oninput = cnt;
    const save = () => { S.letter = { m: $('msg').value.trim(), to: $('to').value.trim(), fr: $('fr').value.trim() }; };
    $('prev').onclick = () => { save(); show('write'); };
    $('bake').onclick = () => { save(); bakeSend(); };
  } else if (s === 'sent') {
    view('done'); steps(4); setTitle(cookieName()); setStatus(S.letter.to ? `${S.letter.to}에게 보낼 준비가 됐어요` : '이제 친구에게 보내볼까요?');
    const canShare = !!navigator.share && window.self === window.top;
    flow.innerHTML = `<p class="lead" id="msgline"></p>
      <div class="linkbox"><input type="text" id="link" readonly aria-label="보낼 링크"><button class="btn main" id="send">${canShare ? I.share + '보내기' : I.copy + '링크 복사'}</button></div>
      <p class="hint" id="linknote"></p>
      <div class="row"><button class="btn ghost" id="preview">${I.eye}받는 화면</button><button class="btn ghost" id="card">${I.image}카드</button><button class="btn ghost" id="again">${I.again}새로</button></div>`;
    $('msgline').textContent = doneMsg();
    $('link').value = S.link;
    const inFrame = window.self !== window.top;
    $('linknote').textContent = inFrame ? '미리보기 안에서는 링크가 열리지 않아요. 배포한 주소에서는 바로 동작해요.'
      : S.link.length > LINK_WARN ? '아이싱이 많아서 링크가 길어요. 일부 메신저에서 잘리면 카드 이미지와 함께 보내주세요.' : '링크를 연 친구가 오븐을 열고, 후~ 불어 식히고, 쿠키를 쪼개서 쪽지를 봐요.';
    $('send').onclick = async () => {
      if (canShare) { try { await navigator.share({ title: 'Wish Cookie', text: '소원 쿠키가 오븐에서 기다리고 있어요', url: S.link }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(S.link); toast('링크를 복사했어요'); } catch (e) { $('link').select(); toast('링크를 길게 눌러 복사해주세요'); }
    };
    $('preview').onclick = () => startReceive(clean(JSON.parse(JSON.stringify(payload()))), true);
    $('card').onclick = () => import('./card.js').then((m) => m.openCard(S));
    $('again').onclick = restart;
  } else if (s === 'arrive') {
    view('oven'); steps(0);
    setTitle(S.data.fr ? `${S.data.fr}님이 쿠키를 구웠어요` : '소원 쿠키가 도착했어요');
    setStatus(S.data.to ? `To. ${S.data.to}` : '오븐 안에서 따끈하게 기다리는 중이에요');
    flow.innerHTML = '<p class="lead">어떤 쪽지가 숨어 있을까요?</p><button class="btn main wide" id="open">오븐 열기</button>';
    $('open').onclick = openOven;
  } else if (s === 'cool') {
    setTitle('앗, 뜨거워요'); setStatus('후~ 불어서 식혀야 쪼갤 수 있어요');
    const can = micSupported();
    flow.innerHTML = `<div class="meter"><span>온도</span><div class="bar"><i class="hot" id="heat" style="width:100%"></i></div><span class="temp" id="temp">180°</span></div>
      <p class="hint" id="howto">${micState.on ? '마이크에 대고 후~ 길게 불어보세요' : can ? '마이크에 대고 불거나, 버튼을 꾹 누르고 있어도 돼요' : '버튼을 꾹 누르고 있으면 후~ 불어줘요'}</p>
      <div class="meter" id="microw" ${micState.on ? '' : 'hidden'}><span>입김</span><div class="bar"><i id="micbar"></i></div></div>
      <div class="row">${can && !micState.on ? `<button class="btn ghost" id="micbtn">${I.mic}마이크로 불기</button>` : ''}<button class="btn main hold" id="blow">꾹 눌러서 후~</button></div>`;
    const b = $('blow');
    b.onpointerdown = (e) => { e.preventDefault(); S.held = true; b.classList.add('on'); b.setPointerCapture(e.pointerId); };
    const up = () => { S.held = false; b.classList.remove('on'); };
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, up);
    b.onkeydown = (e) => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); S.held=true; } };
    b.onkeyup = b.onblur = up;
    b.oncontextmenu = (e) => e.preventDefault();
    if ($('micbtn')) $('micbtn').onclick = async () => { const ok = await startMic(); if (S.step !== 'cool') { stopMic(); return; } if (ok) show('cool'); else { $('howto').textContent = micState.error; $('micbtn').remove(); } };
  } else if (s === 'crack') {
    S.held = false; S.steamOn=0; stopMic(); view('crack');
    setTitle('다 식었어요'); setStatus('쿠키를 톡 눌러서 쪼개보세요');
    flow.innerHTML = '<button class="btn main wide" id="crk">톡 쪼개기</button>';
    $('crk').onclick = crack;
  } else if (s === 'letterOpen') {
    view('open'); setTitle('너에게 전하고 싶은 말'); setStatus('');
    flow.innerHTML = `<div class="slip"><span class="to" id="toText"></span><span id="slipText"></span><span class="from" id="fromText"></span></div>
      <div class="row"><button class="btn ghost" id="replay">${I.again}다시 보기</button><button class="btn main" id="mine">나도 구워서 보내기</button></div>`;
    $('toText').textContent = S.data.to ? `To. ${S.data.to}` : 'To. 너에게';
    $('slipText').textContent = S.data.m || '메리 크리스마스!';
    $('fromText').textContent = S.data.fr ? `From. ${S.data.fr}` : '';
    $('replay').onclick = () => startReceive(S.data, S.previewing);
    $('mine').onclick = () => { if (location.hash) history.replaceState(null, '', location.pathname + location.search); S.letter = { m: '', to: '', fr: '' }; restart(); };
  }
}

// ---------- 굽기 ----------
const bakeTarget = () => { const c = Math.min(ck.coverage, 0.45); return { puff: 0.29 + c * 0.62, wide: 0.02 + c * 0.06, passes: ck.coverage < 0.12 ? 1 : Math.min(2, Math.round(1 + ck.coverage * 2)) }; };
const IN_Y = OY + RACK;
async function slideIn(onSlide) {
  await tween(700, (k) => door.rotation.x = ease(k) * Math.PI / 2);
  await tween(360, (k) => tray.position.y = easeOut(k) * (IN_Y + 0.2));
  let fired = false;
  await tween(1400, (k) => { tray.position.z = ease(k) * TZ; if (onSlide && !fired && k > 0.42) { fired = true; onSlide(); } });
  await tween(260, (k) => tray.position.y = IN_Y + 0.2 - easeIn(k) * 0.2);
  await tween(560, (k) => door.rotation.x = (1 - ease(k)) * Math.PI / 2);
}
async function slideOut(v) {
  await tween(700, (k) => door.rotation.x = ease(k) * Math.PI / 2);
  await tween(260, (k) => tray.position.y = IN_Y + easeOut(k) * 0.2);
  view(v);
  await tween(1400, (k) => tray.position.z = TZ * (1 - ease(k)));
  await tween(360, (k) => tray.position.y = (IN_Y + 0.2) * (1 - ease(k)));
  tween(560, (k) => door.rotation.x = (1 - ease(k)) * Math.PI / 2);
}
// 쟁반이 식탁으로 돌아오면 다시 쟁반 위 자기 자리로 폴짝
// ---------- 제빵사가 쟁반을 들어 오븐에 넣고 / 꺼내요 ----------
// 쟁반 양옆 식탁 위에 서서 쟁반을 바라보고, 쪼그려 앉아 테두리를 잡고 → 머리 위로 들어 →
// 옆걸음으로 오븐 앞까지 → 쏙 밀어 넣어요. 다리는 실제 이동 거리만큼만 움직여요.
const OVEN_FRONT_Z = -2.15;
const carryPos = () => bakers.forEach((b) => b.root.position.set((b.kind ? 1 : -1) * CARRY.x, TABLE_Y, tray.position.z + CARRY.dz));
async function carryWalk(z0, z1, ms) {
  // 한 걸음씩 가다 서다 (걸음마다 쟁반이 살짝 출렁)
  const n = Math.max(3, Math.round(Math.abs(z1 - z0) / 0.5));
  await tween(ms, (k) => {
    const s = k * n, i = Math.floor(s), f = s - i;
    const e = Math.min(1, (i + ease(Math.min(1, f * 1.25))) / n);
    tray.position.z = z0 + (z1 - z0) * e;
    tray.position.y = CARRY.y + Math.sin(Math.min(1, f * 1.25) * Math.PI) * 0.018;
    tray.rotation.z = Math.sin(s * Math.PI) * 0.012;
    carryPos();
  });
  tray.rotation.z = 0;
}
async function carryIn() {
  view('carry'); hush();
  bakers.forEach((b) => { b.yawGoal = (b.kind ? -1 : 1) * 0.3; });
  say(A, '이제 구워보자!', 1700); cheer(A, 900); cheer(B, 900);
  await wait(570);
  // 쟁반 양옆 식탁으로 폴짝 내려가서 쟁반을 바라봐요
  await Promise.all(bakers.map((b) => hop(b, (v) => v.set((b.kind ? 1 : -1) * CARRY.x, TABLE_Y, tray.position.z + CARRY.dz), { ms: 560, h: 0.3 })));
  bakers.forEach((b) => { b.yawGoal = faceTray(b); });
  tween(700, (k) => door.rotation.x = ease(k) * Math.PI / 2);
  await wait(230);
  // 쪼그려 앉아 테두리 잡기
  say(B, '하나, 둘, 셋!', 1500);
  bakers.forEach((b) => { b.goal.crouch = 1; b.goal.lift = 1; b.reach = 0.6; });
  await wait(320);
  // 영차! 머리 위로 들어 올리기
  bakers.forEach((b) => { b.goal.crouch = 0; b.goal.effort = 1; });
  await tween(620, (k) => { const e = ease(k); tray.position.y = e * CARRY.y; bakers.forEach((b) => { b.reach = 0.6 + e * 1.8; }); carryPos(); });
  bakers.forEach((b) => { b.goal.effort = 0.35; });
  view('carry');
  say(A, '영차, 영차!', 2000);
  await carryWalk(tray.position.z, OVEN_FRONT_Z - CARRY.dz, 1620);
  view('oven');
  // 쏙! 오븐 안으로 밀어 넣기
  say(B, '쏙!', 1200);
  bakers.forEach((b) => { b.goal.push = 0.7; b.goal.effort = 1; });
  const z0 = tray.position.z;
  await tween(1100, (k) => {
    const e = easeOut(k);
    tray.position.z = z0 + (TZ - z0) * e; tray.position.y = CARRY.y + (IN_Y - CARRY.y) * e;
    bakers.forEach((b) => { b.reach = 2.4 - Math.min(1, k * 2.5) * 0.85; });
  });
  // 손 털고 돌아서서 응원
  bakers.forEach((b) => { b.goal.lift = 0; b.goal.push = 0; b.goal.effort = 0; clap(b, 700); });
  tween(560, (k) => door.rotation.x = (1 - ease(k)) * Math.PI / 2);
  await wait(650);
  bakers.forEach((b) => { b.yawGoal = (b.kind ? -1 : 1) * 0.3; });
  wave(A, 1600); say(A, '맛있게 구워져라~', 2200);
  await wait(500);
}
async function carryOut(v) {
  hush();
  bakers.forEach((b) => { b.yawGoal = faceTray(b); });
  await tween(700, (k) => door.rotation.x = ease(k) * Math.PI / 2);
  say(A, '꺼내자! 조심조심~', 1800);
  bakers.forEach((b) => { b.goal.lift = 1; b.reach = 1.55; b.goal.effort = 0.5; });
  const z1 = OVEN_FRONT_Z - CARRY.dz;
  await tween(1100, (k) => {
    const e = ease(k);
    tray.position.z = TZ + (z1 - TZ) * e; tray.position.y = IN_Y + (CARRY.y - IN_Y) * e;
    bakers.forEach((b) => { b.reach = 1.55 + 0.85 * e; });
  });
  view('carry');
  bakers.forEach((b) => { b.goal.effort = 0.35; });
  await carryWalk(tray.position.z, 0, 1620);
  view(v);
  // 살살 내려놓기
  bakers.forEach((b) => { b.goal.crouch = 1; b.goal.effort = 0.8; });
  await tween(750, (k) => { const e = ease(k); tray.position.y = CARRY.y * (1 - e); bakers.forEach((b) => { b.reach = 2.4 - 1.8 * e; }); });
  tray.position.set(0, 0, 0);
  bakers.forEach((b) => { b.goal.lift = 0; b.goal.crouch = 0; b.goal.effort = 0; clap(b, 600); });
  tween(560, (k) => door.rotation.x = (1 - ease(k)) * Math.PI / 2);
  await wait(500);
}
function hopOnTray() {
  return Promise.all(bakers.map((b) => hop(b, trayTarget(b, ck.frame.w), { ms: 600, h: 0.55, parent: tray, local: trayTarget(b, ck.frame.w, true) })))
    .then(() => bakers.forEach((b) => { b.yawGoal = (b.kind ? -1 : 1) * 0.38; }));
}
function payload() { return { v: 1, s: S.shapeKey, f: S.shapeKey === 'free' ? SHAPES.free[1] : undefined, o: st.ops, m: S.letter.m, to: S.letter.to, fr: S.letter.fr }; }
async function bakeSend() {
  $('app').dataset.step='bake';hush();play([79,83,86]);
  S.step = 'bake'; busy(true); canvas.classList.remove('pen'); steps(4);
  measure();
  setTitle('오븐에 넣는 중'); setStatus('');
  const linkP = encode(payload()).then((s) => { S.link = location.origin + location.pathname + '#c=' + s; });
  await carryIn();
  view('bake');
  const meter=document.createElement('div');
  meter.id='bakeMeter';meter.innerHTML='<i></i><span></span>'; $('app').append(meter);
  setTimeout(() => { if (S.step === 'bake') { B.yawGoal = -0.25; say(B, '두근두근…', 1800); } }, 1600);
  setTitle('굽는 중'); setStatus('180°C · 소원이 부풀고 있어요');
  ovenHeat(1);
  const { puff: P0, wide, passes } = bakeTarget();
  let done = 0, lastR = 0, browned=false;
  placeDrops(); uMeltAmt.value = Math.min(1, ck.coverage * 3.5 + 0.15);
  await tween(reduceMotion ? 300 : 3800, (k) => {
    meter.firstChild.style.transform='scaleX('+k+')';
    meter.lastChild.textContent=Math.round(100*k)+'%';
    uMelt.value = Math.max(0, (k - 0.25) / 0.75);
    const e = ease(Math.min(1, k * 1.05));
    ck.puff = P0 * e; U.bake.value = Math.min(1, k * 1.08) ** 1.3;
    cookie.scale.set(1 + wide * e, 1, 1 + wide * e);
    const previous = done;
    while (done < passes && k > (done + 0.5) / passes) { spreadPass(1.4); done++; }
    if (k > 0.45 && !browned) { browned=true; setStatus(ck.coverage > 0.46 ? '아이싱에 반짝이는 윤기가 돌아요' : '구움색이 노릇하게 올라와요'); }
    const now = performance.now();
    if (previous !== done || now - lastR > 80 || k >= 1) {
      lastR = now;
      if (previous !== done) refresh(); else updateHeights(false);
    }
  });
  uMelt.value = 0; pushGrids(true);
  meter.remove(); play([88,91,95],.45);
  setTitle('띵!'); setStatus('다 구워졌어요'); rig.shake = 0.5;
  bakers.forEach((b) => { b.yawGoal = (b.kind ? -1 : 1) * 0.3; cheer(b, 1200); }); say(B, '띵! 완성이다!', 1800);
  ovenHeat(0);
  await wait(650);
  await carryOut('done');
  await hopOnTray();
  S.steamOn = 0.7; await linkP;
  show('sent');
  setTimeout(() => { if (S.step === 'sent') S.steamOn = 0; }, 3500);
}

// ---------- 받는 사람 ----------
export async function startReceive(d, isPreview) {
  S.data = d; S.previewing = isPreview; S.mode = 'receive';
  S.step = 'loading'; busy(true); stopMic();
  S.shapeKey = d.s; if (d.s === 'free') SHAPES.free = ['나만의', d.f];
  buildCookie(SHAPES[S.shapeKey][1]);
  hush(); placeAtOven();
  cookie.scale.setScalar(1);
  await replay(d.o, ck.frame, ck.S); st.ops = d.o.slice();
  refresh(); measure();
  const { puff: P0, wide, passes } = bakeTarget();
  for (let i = 0; i < passes; i++) spreadPass(1.4);
  ck.puff = P0; U.bake.value = 1; cookie.scale.set(1 + wide, 1, 1 + wide); refresh(); pushGrids(false);
  // 보낸 쪽과 같은 녹은 아이싱 모양이 되도록 녹는 과정을 한 번에 돌려요
  placeDrops(); uMeltAmt.value = Math.min(1, ck.coverage * 3.5 + 0.15); uDt.value = 1 / 60;
  uMelt.value = 0;
  await paintSlip(d.m || '메리 크리스마스!');
  resetBreak(); S.heat = 1; S.steamOn = 0;
  tray.position.set(0, IN_Y, TZ); door.rotation.x = 0; ovenHeat(0.85);
  view('oven', true);
  show('arrive');
}
async function openOven() {
  play([74,79,83]); hush(); S.step = 'opening'; busy(true);
  setTitle('오븐을 여는 중'); setStatus('');
  ovenHeat(0.25);
  await carryOut('cool');
  ovenHeat(0);
  await hopOnTray();
  S.heat = 1; S.steamOn = 1;
  show('cool');
}
function resetBreak() {
  halves.forEach((h) => { h.position.set(0, 0, 0); h.rotation.set(0, 0, 0); });
  slip.visible = false; crumbs.visible = false; crumbs.castShadow = false; setContactShadow(1);
}
async function crack() {
  if (S.step !== 'crack') return;
  play([54,81,88],.15); hush(); S.step = 'breaking'; busy(true); canvas.classList.remove('tap');
  const top = topY();
  crumbU.top.value = top; crumbU.len.value = ck.frame.h * 0.8;
  // 살짝 금이 가는 예고
  await tween(140, (k) => { halves[0].rotation.z = -0.03 * Math.sin(k * Math.PI); halves[1].rotation.z = 0.03 * Math.sin(k * Math.PI); });
  await wait(90);
  if (pileClear) renderer.compute(pileClear);
  renderer.compute(crumbInit); crumbs.visible = true; crumbs.castShadow = true; drops.visible = false;
  rig.shake = 0.8; setContactShadow(0.35);
  if (!reduceMotion) for (let i = 0; i < 24; i++) {
    const star = document.createElement('span'), a = i * Math.PI / 12;
    star.className = 'glint';
    star.setAttribute('aria-hidden', 'true');
    star.textContent = i % 2 ? '✦' : '✧';
    star.style.setProperty('--dx', Math.cos(a) * (22 + i % 4 * 6) + 'vmin');
    star.style.setProperty('--dy', Math.sin(a) * (26 + i % 5 * 5) + 'vmin');
    $('app').append(star);
    setTimeout(() => star.remove(), 1100);
  }
  bakers.forEach((b) => cheer(b, 1400));
  slip.visible = true;
  tween(1600, (k) => {
    const e = easeOut(k);
    slip.position.set(0, top * 0.5 + e * 1.05, 0.38 * e);
    slip.rotation.set(-Math.PI / 2 * (1 - e) - 0.35 * e, 0, Math.sin(k * 7) * 0.07 * (1 - k));
    slip.scale.set(0.15 + 1.05 * back(Math.min(1, k * 1.25)), 1.23, 1);
  });
  await tween(900, (k) => {
    const e = back(k);
    halves[0].position.set(-0.55 * e, 0.12 * Math.sin(k * Math.PI), 0); halves[0].rotation.z = 0.3 * e;
    halves[1].position.set(0.55 * e, 0.12 * Math.sin(k * Math.PI), 0); halves[1].rotation.z = -0.3 * e;
  });
  await wait(500);
  show('letterOpen');
}

export function restart() {
  stopMic(); sugar.visible = false; drops.visible = false; S.mode = 'send'; S.data = null; S.steamOn = 0; S.heat = 0; ovenHeat(0);
  tray.position.set(0, 0, 0); cookie.scale.setScalar(1); resetBreak(); door.rotation.x = 0;
  hush(); placeOnTray(); S.greeted = false; S.praised = false;
  makeDough(); show('shape');
}

// ---------- 제빵사 대사 ----------
const SHAPE_LINES = { person: '나랑 닮았다!', wish: '반짝반짝 소원별!', star: '반짝반짝 별 쿠키!', tree: '트리 쿠키 좋아!', heart: '하트 최고야~', round: '동글동글 귀여워!', mitten: '장갑 쿠키 따뜻해 보여!', free: '직접 그린 거야? 멋지다!' };
export function ready() { S.ready = true; talk(S.step, 'boot'); }
function talk(s, prev) {
  if (!S.ready) return;
  if (s === 'shape') {
    if (prev === 'shape') { say(B, SHAPE_LINES[S.shapeKey] || '좋아!', 1700); cheer(B, 600); return; }
    if (!S.greeted) {
      S.greeted = true; wave(A, 1700); say(A, '안녕! 어떤 걸 만들어볼까?', 2600);
      setTimeout(() => { if (S.step === 'shape') say(B, '모양부터 골라줘!', 2200); }, 2300);
    }
  } else if (s === 'write') { if (prev !== 'letter') { say(A, '아이싱으로 꾸며보자!', 2200); } }
  else if (s === 'letter') say(B, '쿠키 속에 몰래 쪽지를 넣자', 2400);
  else if (s === 'sent') { wave(A, 1600); say(A, '친구한테 보내자!', 2400); }
  else if (s === 'arrive') { wave(B, 1800); say(B, '쿠키가 도착했어!', 2400); setTimeout(() => { if (S.step === 'arrive') say(A, '오븐을 열어볼까?', 2200); }, 2100); }
  else if (s === 'cool' && prev !== 'cool') { say(A, '앗 뜨거! 후~ 불어줘!', 2600); }
  else if (s === 'crack') { cheer(B, 800); say(B, '이제 톡! 쪼개봐', 2400); }
  else if (s === 'letterOpen') { say(A, '소원이 나왔다!', 2600); cheer(A, 1200); }
}

// ---------- 매 프레임 ----------
addEventListener('keydown', (e) => { if (e.code === 'Space' && S.step === 'cool' && !/INPUT|TEXTAREA|BUTTON/.test(e.target.tagName)) { e.preventDefault(); S.held = true; } });
addEventListener('keyup', (e) => { if (e.code === 'Space') S.held = false; });
export function updateFlow(dt, t) {
  // 그리는 동안 색만 전송하고 블러와 높이는 손을 뗄 때 다시 계산한다.
  if(S.dirty) { inkT.needsUpdate=true; S.dirty=false; }
  if (S.step === 'shape' && !reduceMotion) cookie.rotation.y += (Math.sin(t * 0.6) * 0.22 - cookie.rotation.y) * 0.08;
  else cookie.rotation.y *= 0.9;
  if (S.step === 'cool') {
    const m = micBlow();
    const mb = $('micbar'); if (mb) mb.style.width = m.level * 100 + '%';
    S.blowPow = S.held ? 1 : m.pow;
    if (S.blowPow > 0) { S.heat = Math.max(0, S.heat - dt / 3.4 * S.blowPow); cookie.rotation.z = Math.sin(t * 40) * 0.01 * S.blowPow; }
    else { S.heat = Math.min(1, S.heat + dt * 0.03); cookie.rotation.z = 0; }
    const hb = $('heat'); if (hb) hb.style.width = S.heat * 100 + '%';
    const tp = $('temp'); if (tp) {
      const temp=Math.round(25 + S.heat * 155) + '°';
      if(tp.textContent!==temp) tp.textContent=temp;
    }
    // 뜨거울수록 김(연기)이 많이 피어오르고, 후~ 불면 연기가 뒤로 흩날려요
    S.steamOn = (0.25 + S.heat * 1.1) * (1 + S.blowPow * 0.6);
    if (S.heat <= 0) { cookie.rotation.z = 0; show('crack'); }
  } else S.blowPow = 0;
  updateBakers(dt, t, S.step === 'cool' ? S.blowPow : 0);
  uDt.value = dt;
  uBlowPow.value = S.step === 'cool' ? S.blowPow : 0;
  uBlowAcc.value = ['cool', 'crack', 'breaking', 'letterOpen'].includes(S.step) ? 1 - S.heat : 0;
  if (drops.visible && uMelt.value > 0) renderer.compute(meltStep);
  steamU.emit.value = S.steamOn * 0.6; steamU.blow.value = S.blowPow;
  tray.getWorldPosition(steamU.cen.value); steamU.cen.value.y += topY();
  steamU.area.value.set(ck.frame.w * 0.75, ck.frame.h * 0.75);
  steam.visible = S.steamOn > 0 && !reduceMotion;
  if(steam.visible) renderer.compute(steamUpdate);
  if (crumbs.visible && S.step==='breaking') renderer.compute(crumbUpdate);
}

// ---------- 시작 ----------
export async function boot() {
  const h = location.hash;
  if (h.startsWith('#c=')) {
    try { const d = await decode(h.slice(3)); await startReceive(d, false); return; }
    catch (e) { toast('링크가 깨져 있어서 새 쿠키로 시작할게요', 3200); history.replaceState(null, '', location.pathname + location.search); }
  }
  makeDough(); show('shape');
}
export function onHidden() { S.held = false; if (S.step === 'cool') { stopMic(); show('cool'); } }
export { slip };
