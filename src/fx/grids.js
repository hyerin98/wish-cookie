import { instancedArray, uniform, mix } from 'three/tsl';
import { Q } from '../core/renderer.js';

// 쿠키 높이·거리 격자를 GPU 버퍼로 올려서 입자들이 쿠키 표면을 따라 움직이게 해요
export const N = Q.N;
export const G1 = (N + 1) ** 2;
export const hBuf = instancedArray(new Float32Array(G1), 'float');
export const dBuf = instancedArray(new Float32Array(G1), 'float');
export const uS = uniform(3), uDt = uniform(1 / 60);
export const uBlowAcc = uniform(0), uBlowPow = uniform(0), uMelt = uniform(0), uMeltAmt = uniform(0);

export function sampleGrid(buf, x, z) {
  const gx = x.div(uS).add(0.5).mul(N).clamp(0, N - 0.001), gz = z.div(uS).add(0.5).mul(N).clamp(0, N - 0.001);
  const ix = gx.floor(), iz = gz.floor(), fx = gx.sub(ix), fz = gz.sub(iz);
  const i0 = iz.mul(N + 1).add(ix).toInt();
  return mix(mix(buf.element(i0), buf.element(i0.add(1)), fx), mix(buf.element(i0.add(N + 1)), buf.element(i0.add(N + 2)), fx), fz);
}
