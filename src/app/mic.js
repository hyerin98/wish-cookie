// 마이크 입김: RMS 음량을 처음 0.7초 주변 소음으로 보정해서 "후~"만 골라내요
let mic = null;
export const micState = { on: false, error: '' };
export const micSupported = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.isSecureContext);

export async function startMic() {
  if (mic) return true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const ac = new (window.AudioContext || window.webkitAudioContext)(); await ac.resume();
    const an = ac.createAnalyser(); an.fftSize = 1024;
    const src = ac.createMediaStreamSource(stream); src.connect(an);
    mic = { stream, ac, an, src, buf: new Float32Array(an.fftSize), base: 0.01, t0: performance.now() };
    micState.on = true; micState.error = '';
    return true;
  } catch (e) {
    mic = null; micState.on = false;
    micState.error = e && e.name === 'NotAllowedError' ? '마이크 권한이 없어서 꾹 누르기로 할게요.' : '여기서는 마이크를 쓸 수 없어서 꾹 누르기로 할게요.';
    return false;
  }
}
// 0~1 바람 세기와 원래 음량
export function micBlow() {
  if (!mic) return { pow: 0, level: 0 };
  mic.an.getFloatTimeDomainData(mic.buf);
  let s = 0; for (const v of mic.buf) s += v * v;
  const rms = Math.sqrt(s / mic.buf.length);
  if (performance.now() - mic.t0 < 700) { mic.base = Math.max(mic.base, rms); return { pow: 0, level: 0 }; }
  const thr = Math.max(0.045, mic.base * 2.5);
  return { pow: rms > thr ? Math.min(1, 0.35 + (rms - thr) / 0.12) : 0, level: Math.min(1, rms / (thr * 2)) };
}
// 다 쓰면 스트림·오디오 컨텍스트를 꼭 정리 (마이크 표시등 꺼짐)
export function stopMic() {
  if (!mic) return;
  try { mic.src.disconnect(); } catch (e) { /* 이미 끊김 */ }
  mic.stream.getTracks().forEach((t) => t.stop());
  mic.ac.close().catch(() => {});
  mic = null; micState.on = false;
}
