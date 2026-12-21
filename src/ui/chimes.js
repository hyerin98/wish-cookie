let audio, enabled = true;
const button = document.querySelector('#sound');
function unlock() {
  if (!enabled || !window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state==='suspended') audio.resume().catch(()=>{});
}
window.addEventListener('pointerdown',unlock,{once:true});
button.onclick=()=>{
  enabled=!enabled;
  button.setAttribute('aria-pressed',String(enabled));
  button.setAttribute('aria-label',enabled?'소리 끄기':'소리 켜기');
  unlock(); play([76,83]);
};
export function play(keys, duration=.22) {
  if(!enabled || !audio || document.hidden) return;
  keys.forEach((key,i)=>{
    const t=audio.currentTime+.096*i;
    const osc=audio.createOscillator(), gain=audio.createGain();
    osc.frequency.value=440*2**((key-69)/12);
    gain.gain.setValueAtTime(.0001,t);
    gain.gain.linearRampToValueAtTime(.075,t+.009);
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration*2);
    osc.connect(gain); gain.connect(audio.destination); osc.start(t);osc.stop(t+duration*2);
  });
}
