import { $, cvs } from '../core/utils.js';
import { renderer, camera } from '../core/renderer.js';
import { pipeline, postU } from '../render/post.js';
import { steam, sugar } from '../fx/particles.js';
import { layout } from './layout.js';
import { rig } from '../scene/camera.js';

// 카드 이미지 (1080×1350, 인스타 피드 비율): 지금 쿠키를 제품 사진처럼 다시 찍고 종이 띠를 얹어요
let cardCanvas = null, downloads = null;
if (window.claude && typeof window.claude.use === 'function') window.claude.use('downloads').then((d) => { downloads = d; }).catch(() => {});

export async function openCard(S) {
  try { await Promise.all([document.fonts.load('700 60px "Gowun Batang"'), document.fonts.load('italic 600 60px "Cormorant Garamond"')]); } catch (e) { /* 기본 글꼴 */ }
  const W = 1080, H = 1350, c = cvs(W, H), g = c.getContext('2d');
  // 3D 촬영
  const saved = { pos: camera.position.clone(), q: camera.quaternion.clone(), view: camera.view && { ...camera.view }, aspect: camera.aspect, fov: camera.fov, focus: postU.focus.value };
  const sv = steam.visible; steam.visible = false;
  renderer.setPixelRatio(1); renderer.setSize(W, H, false);
  camera.clearViewOffset(); camera.aspect = W / H; camera.fov = 26;
  camera.position.set(0.0, 4.4, 4.6); camera.lookAt(0, 0.12, -0.25); camera.updateProjectionMatrix();
  postU.focus.value = camera.position.distanceTo({ x: 0, y: 0.12, z: -0.25 });
  pipeline.render();
  g.drawImage(renderer.domElement, 0, 0, W, H);
  steam.visible = sv;
  camera.position.copy(saved.pos); camera.quaternion.copy(saved.q); camera.aspect = saved.aspect; camera.fov = saved.fov; postU.focus.value = saved.focus;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  layout(true);
  // 위아래 그라데이션 + 글자
  let gr = g.createLinearGradient(0, 0, 0, 300); gr.addColorStop(0, 'rgba(18,12,10,.78)'); gr.addColorStop(1, 'rgba(18,12,10,0)');
  g.fillStyle = gr; g.fillRect(0, 0, W, 300);
  gr = g.createLinearGradient(0, H - 380, 0, H); gr.addColorStop(0, 'rgba(18,12,10,0)'); gr.addColorStop(1, 'rgba(18,12,10,.86)');
  g.fillStyle = gr; g.fillRect(0, H - 380, W, 380);
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#ead19a'; g.font = 'italic 600 52px "Cormorant Garamond", serif'; g.fillText('Wish Cookie', 72, 112);
  g.fillStyle = 'rgba(246,235,217,.75)'; g.font = '400 30px "Gowun Batang", serif'; g.fillText('쿠키를 쪼개면 소원이 나와요', 72, 164);
  g.fillStyle = '#f6ebd9'; g.font = '700 76px "Gowun Batang", serif';
  g.fillText(S.letter.to ? `To. ${S.letter.to}` : 'Merry Christmas', 72, H - 128);
  g.textAlign = 'right'; g.font = '400 34px "Gowun Batang", serif'; g.fillStyle = '#ead19a';
  g.fillText(S.letter.fr ? `From. ${S.letter.fr}` : '', W - 72, H - 132);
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
