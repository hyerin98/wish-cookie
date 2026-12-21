import * as THREE from 'three/webgpu';
import { color, mix, mx_fractal_noise_float, positionLocal, vec3, float } from 'three/tsl';
import { mesh, rbox } from '../core/utils.js';
import { scene } from '../core/renderer.js';

// 베이킹 팬(알루미늄) + 유산지. 쿠키·슈가·부스러기·쪽지가 이 그룹에 붙어요.
export const tray = new THREE.Group(); scene.add(tray);
{
  const alu = new THREE.MeshStandardNodeMaterial({ metalness: 0.85, envMapIntensity: 2.2 });
  const brushed = mx_fractal_noise_float(vec3(positionLocal.x.mul(1.5), positionLocal.z.mul(90), 0), 2, 2, 0.5);
  alu.colorNode = mix(color('#b9b6b0'), color('#d9d6cf'), brushed.mul(0.5).add(0.5));
  alu.roughnessNode = brushed.mul(0.06).add(0.32);
  mesh(rbox(3.5, 0.05, 3.5, 0.02), alu, tray, 0, -0.055, 0).castShadow = false;
  // 둘레 턱
  for (const [w, d, x, z] of [[3.6, 0.08, 0, 1.76], [3.6, 0.08, 0, -1.76], [0.08, 3.6, 1.76, 0], [0.08, 3.6, -1.76, 0]]) mesh(rbox(w, 0.12, d, 0.035), alu, tray, x, -0.01, z);
  // 유산지: 살짝 구겨진 굴곡
  const geo = new THREE.PlaneGeometry(3.25, 3.25, 48, 48); geo.rotateX(-Math.PI / 2);
  const pa = geo.attributes.position;
  for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), z = pa.getZ(i); pa.setY(i, (Math.sin(x * 5.1 + z * 2.3) * Math.sin(z * 4.3 - x) * 0.004) + Math.max(0, Math.abs(x) - 1.45) * 0.05 + Math.max(0, Math.abs(z) - 1.45) * 0.05); }
  geo.computeVertexNormals();
  const paper = new THREE.MeshStandardNodeMaterial({ roughness: 0.92 });
  const fib = mx_fractal_noise_float(vec3(positionLocal.xz.mul(14), 2), 3, 2, 0.5);
  paper.colorNode = mix(color('#efe5d1'), color('#e3d5bb'), fib.mul(0.5).add(0.5));
  const pp = mesh(geo, paper, tray, 0, -0.026, 0); pp.rotation.y = 0.03; pp.castShadow = false;
}
export const cookieMount = new THREE.Group(); tray.add(cookieMount);
