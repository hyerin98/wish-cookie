import * as THREE from 'three/webgpu';
import { cvs, tex, seeded } from '../core/utils.js';

function cloth() {
  const c = cvs(512), g = c.getContext('2d'), random = seeded(313);
  g.fillStyle = '#284840'; g.fillRect(0, 0, 512, 512);
  for (let j=0; j<2; j++) {
    for (let i=0; i<512; i+=128) {
      g.fillStyle = '#08292377'; g.fillRect(i,0,54,512);
      g.fillStyle = '#d0d29519'; g.fillRect(i+72,0,27,512);
      g.fillStyle = '#ffb6536b'; g.fillRect(i+84,0,2,512);
      g.fillStyle = '#cef4cf31'; g.fillRect(i+7,0,4,512);
    }
    for (let i=0;i<16000;i++){
      g.fillStyle = random()>.5?'#ffeab615':'#10071526';
      g.fillRect(random()*512,random()*512,1,6);
    }
    g.translate(512,0);g.rotate(Math.PI/2);
  }
  const map=tex(c);
  map.wrapS=map.wrapT=THREE.RepeatWrapping; map.repeat.set(18,12);map.anisotropy=2;
  return map;
}
export const tablecloth = new THREE.MeshStandardMaterial({map:cloth(),roughness:.94});

export function parchment() {
  const c=cvs(1024), g=c.getContext('2d'), random=seeded(778);
  const bg=g.createRadialGradient(500,465,110,512,512,690);
  bg.addColorStop(0,'#fff2ca');bg.addColorStop(1,'#dca575');g.fillStyle=bg;g.fillRect(0,0,1024,1024);
  for(let i=0;i<75000;i++){
    g.fillStyle=random()>.5?'#ad520c18':'#fffffe41';g.fillRect(random()*1024,random()*1024,random()*4,2);
  }
  g.translate(512,512);
  for(let i=0;i<4;i++){
    g.rotate(Math.PI/2);
    g.lineWidth=3;g.strokeStyle='#ac4b3499';g.setLineDash([12,8]);g.beginPath();g.moveTo(-420,-486);g.lineTo(420,-486);g.stroke();g.setLineDash([]);
    g.fillStyle='#a8452f88';
    for(let j=-6;j<=6;j++){
      g.beginPath();g.arc(j*64,-462,3,0,7);g.fill();
    }
    g.save();g.translate(-434,-434);
    for(let j=0;j<2;j++){
      g.fillStyle='#32654b';g.beginPath();g.ellipse(31,0,44,15,0,0,7);g.fill();
      g.fillStyle='#498258';g.beginPath();g.ellipse(29,9,29,10,.52,0,7);g.fill();g.scale(-1,1);g.rotate(Math.PI/2);
    }
    g.restore();
    for(let [x,y] of [[-463,-454],[-434,-462],[-445,-430]]){
      g.fillStyle='#b42b2f';g.beginPath();g.arc(x,y,17,0,7);g.fill();
      g.fillStyle='#ffbc89';g.beginPath();g.arc(x-5,y-6,4,0,7);g.fill();
    }
    for(let [x,y,r] of [[-322,-330,27],[-288,-358,10],[-374,-270,14],[-155,-377,16],[-96,-359,8]]){
      g.fillStyle='#bd722e98';g.beginPath();
      for(let k=0;k<8;k++){const a=k*Math.PI/4,l=k%2?r*.24:r;g.lineTo(x+l*Math.cos(a),y+l*Math.sin(a))}
      g.fill();
    }
  }
  const map=tex(c);map.anisotropy=4;
  return new THREE.MeshStandardMaterial({map,roughness:1});
}
