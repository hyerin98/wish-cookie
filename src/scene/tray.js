import { parchment } from './linen.js';
import * as THREE from 'three/webgpu';
import { color, mix, mx_fractal_noise_float, positionLocal, vec3, float } from 'three/tsl';
import { mesh, rbox } from '../core/utils.js';
import { scene } from '../core/renderer.js';

// 베이킹 팬(알루미늄) + 유산지. 쿠키·슈가·부스러기·쪽지가 이 그룹에 붙어요.
export const tray = new THREE.Group(); scene.add(tray);
{
  const alu = new THREE.MeshStandardMaterial({color:'#a41d2e',roughness:.24,metalness:.22});
  const piping = new THREE.MeshStandardMaterial({color:'#ffc578',roughness:.27,metalness:.58});
  for(const s of [-1,1]){
    mesh(rbox(3.52,.022,.026,.01),piping,tray,0,.051,s*1.765,false);
    mesh(rbox(.026,.022,3.52,.01),piping,tray,s*1.765,.051,0,false);
  }
  // 바닥 윗면(-0.04)과 유산지(-0.026 ± 주름 0.004) 사이를 충분히 띄워서 z-fighting(깜빡임)이 없게
  mesh(rbox(3.5, 0.05, 3.5, 0.02), alu, tray, 0, -0.065, 0).castShadow = false;
  // 둘레 턱
  for (const [w, d, x, z] of [[3.6, 0.08, 0, 1.76], [3.6, 0.08, 0, -1.76], [0.08, 3.6, 1.76, 0], [0.08, 3.6, -1.76, 0]]) mesh(rbox(w, 0.12, d, 0.035), alu, tray, x, -0.01, z);
  // 유산지: 살짝 구겨진 굴곡
  const geo = new THREE.PlaneGeometry(3.25, 3.25, 48, 48); geo.rotateX(-Math.PI / 2);
  const pa = geo.attributes.position;
  for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), z = pa.getZ(i); pa.setY(i, (Math.sin(x * 5.1 + z * 2.3) * Math.sin(z * 4.3 - x) * 0.004) + Math.max(0, Math.abs(x) - 1.45) * 0.05 + Math.max(0, Math.abs(z) - 1.45) * 0.05); }
  geo.computeVertexNormals();
  const paper = parchment();
  const pp = mesh(geo, paper, tray, 0, -0.026, 0); pp.rotation.y = 0.018; pp.castShadow = false;
}
export const cookieMount = new THREE.Group(); tray.add(cookieMount);
