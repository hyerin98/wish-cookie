import { $, cvs } from '../core/utils.js';
import { renderer, camera, fitPixelRatio, scene, Q } from '../core/renderer.js';
import { pipeline, postU, captureFrame } from '../render/post.js';
import { steam, sugar } from '../fx/particles.js';
import { layout, L } from './layout.js';
import { rig } from '../scene/camera.js';
import { ck, cookie, topY } from '../cookie/cookie.js';
import { setVisible } from '../scene/bakers.js';

// 카드 이미지 (1080×1350, 인스타 피드 비율): 지금 쿠키를 제품 사진처럼 다시 찍고 종이 띠를 얹어요
let cardCanvas = null, downloads = null;
if (window.claude && typeof window.claude.use === 'function') window.claude.use('downloads').then((d) => { downloads = d; }).catch(() => {});

export async function openCard(S) {
  try { await Promise.all([document.fonts.load('60px Jua'), document.fonts.load('600 60px Fredoka')]); } catch (e) { /* 기본 글꼴 */ }
  const W = 1080, H = 1350, c = cvs(W, H), g = c.getContext('2d');
  // 3D 촬영 (다음 프레임 안에서)
  await captureFrame(() => {
    const saved = { pos: camera.position.clone(), q: camera.quaternion.clone(), view: camera.view && { ...camera.view }, aspect: camera.aspect, fov: camera.fov, focus: postU.focus.value };
    const sv = steam.visible; steam.visible = false; setVisible(false);
    renderer.setPixelRatio(1); renderer.setSize(W, H, false);
    // 탑뷰: 쿠키를 바로 위에서 내려다봐서 모양이 찌그러지지 않게 (아래 글자 띠만큼 살짝 위로)
    const fov = 30, tv = Math.tan(fov * Math.PI / 360), sc = cookie.scale.x;
    const hw = ck.frame.w * sc / 2, hh = ck.frame.h * sc / 2;
    const dist = Math.max(hh / 0.56, hw / 0.74 / (W / H)) / tv + topY();
    const pitch = 88 * Math.PI / 180;
    camera.setViewOffset(W, H, 0, 46, W, H); camera.aspect = W / H; camera.fov = fov;
    camera.position.set(0, topY() + Math.sin(pitch) * dist, Math.cos(pitch) * dist); camera.lookAt(0, topY(), 0); camera.updateProjectionMatrix();
    postU.focus.value = dist;
    if(Q.lite) renderer.render(scene,camera); else pipeline.render();
    g.drawImage(renderer.domElement, 0, 0, W, H);
    steam.visible = sv; setVisible(true);
    camera.position.copy(saved.pos); camera.quaternion.copy(saved.q); camera.aspect = saved.aspect; camera.fov = saved.fov; postU.focus.value = saved.focus;
    renderer.setPixelRatio(fitPixelRatio(L.W, L.H)); renderer.setSize(L.W, L.H, false);
    layout(true);
  });
  // 위아래 그라데이션 + 글자
  let gr = g.createLinearGradient(0, 0, 0, 220); gr.addColorStop(0, 'rgba(18,12,10,.7)'); gr.addColorStop(1, 'rgba(18,12,10,0)');
  g.fillStyle = gr; g.fillRect(0, 0, W, 220);
  gr = g.createLinearGradient(0, H - 380, 0, H); gr.addColorStop(0, 'rgba(18,12,10,0)'); gr.addColorStop(1, 'rgba(18,12,10,.86)');
  g.fillStyle = gr; g.fillRect(0, H - 380, W, 380);
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#ead19a'; g.font = '600 54px Fredoka, Jua, sans-serif'; g.fillText('Wish Cookie', 72, 118);
  g.fillStyle = '#f6ebd9'; g.font = '80px Jua, sans-serif';
  g.fillText(S.letter.to ? `To. ${S.letter.to}` : 'Merry Christmas', 72, H - 155, W-144);
  g.textAlign = 'right'; g.font = '38px Jua, sans-serif'; g.fillStyle = '#ead19a';
  g.fillText(S.letter.fr ? `From. ${S.letter.fr}` : '', W - 72, H - 78, W-144);
  g.strokeStyle = 'rgba(234,209,154,.5)'; g.lineWidth = 2; g.strokeRect(36, 36, W - 72, H - 72);
  cardCanvas = c; $('png').src = c.toDataURL('image/jpeg', 0.92);
  $('dlmsg').textContent = '저장이 안 되면 이미지를 길게 누르거나 오른쪽 클릭해서 저장해 주세요.';
  $('modal').hidden = false; $('dl').focus();
}
$('close').onclick = () => { $('modal').hidden = true; };
$('modal').onclick = (e) => { if (e.target.id === 'modal') $('modal').hidden = true; };
$('dl').onclick = () => {
  if (!cardCanvas) return;
  cardCanvas.toBlob(async (blob) => {
    if (downloads) {
      try { await downloads.save({ filename: 'wish-cookie.png', data: blob }); $('dlmsg').textContent = '저장했어요!'; }
      catch (e) { $('dlmsg').textContent = e && e.code === 'declined' ? '저장을 취소했어요.' : '여기서는 저장이 안 돼요. 이미지를 길게 누르거나 오른쪽 클릭해서 저장해 주세요.'; }
      return;
    }
    const file = new File([blob], 'wish-cookie.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { /* 취소 */ }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'wish-cookie.png'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }, 'image/png');
};
export { rig };
