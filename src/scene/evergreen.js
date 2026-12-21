import * as THREE from 'three/webgpu';
import { cvs, seeded, tex, mesh } from '../core/utils.js';

// 솔잎과 말린 오렌지, 열매와 미니 전구. 작은 소품은 한 장의 아틀라스에 그린다.
function pineMat(){
  const c=cvs(768,384), g=c.getContext('2d'), r=seeded(423);
  function line(x,y,X,Y,color,w){
    g.lineWidth=w;g.strokeStyle=color;g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke();
  }
  function dot(x,y,r,color){
    g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,7);g.fill();
  }
  function fade(x,y,r,colors){
    const grad=g.createRadialGradient(x,y,1,x,y,r);
    colors.forEach((v,i)=>grad.addColorStop(i/(colors.length-1),v));return grad;
  }
  g.lineCap='round';
  for(let j=0;j<13;j++){
    g.save();g.translate(30+r()*235,136+r()*100);g.rotate((r()-.5)*.7);
    const len=200+r()*236;
    line(0,0,len,0,'#64462e',8);
    for(let i=0;i<100;i++){
      const x=i/100*len;
      for(let s of [-1,1]){
        const h=(.3+r()*.7)*Math.min(1,(len-x)/100);
        const y=s*h*67;
        line(x,0,x+44+h*53,y,['#042821','#184732','#296041','#2c674c','#5c8454'][Math.floor(r()*5)],3+r()*5);
        if(r()>.79)line(x+32,y*.58,x+44+h*53,y,'#acc281',1);
      }
    }
    g.restore();
  }
  dot(262,201,154,fade(262,201,154,['#120408ee','#1d140cc0','#00000000']));
  dot(255,183,109,'#b14910');dot(255,183,101,'#ffb53b');dot(255,183,94,'#ffe397');
  for(let i=0;i<10;i++){
    const a=i*Math.PI/5;
    g.beginPath();g.moveTo(255,183);g.arc(255,183,86,a+.025,a+.598);g.closePath();g.fillStyle=fade(255,183,85,['#ffe590','#faab36','#ab4915','#da7224']);g.fill();
    for(let j=0;j<95;j++){
      const t=a+.04+r()*.54,rad=14+r()*65;
      line(255+Math.cos(t)*rad,183+Math.sin(t)*rad,255+Math.cos(t)*(rad+5),183+Math.sin(t)*(rad+5),'#fff39562',2);
    }
  }
  dot(255,183,11,'#ffe397');
  for(const [x,y] of [[380,219],[400,165],[437,206],[358,164],[474,174],[408,247],[144,128],[103,147],[148,177]]){
    dot(x+6,y+11,34,fade(x+6,y+11,34,['#1c0016','#00000000']));
    dot(x,y,23,fade(x-7,y-9,33,['#fff6bd','#ff5351','#bb1526','#600d25']));
  }
  for (const [x,y] of [[105,221],[505,110],[347,86],[545,194],[210,294],[586,241]]){
    dot(x,y,60,fade(x,y,60,['#fff8b9','#ffae4085','#ff942100']));dot(x,y,10,'#fff8dc');
  }
  return new THREE.MeshBasicMaterial({map:tex(c),transparent:true,depthWrite:false});
}
export function arrangeBranches(parent,y) {
  const mat=pineMat(), geo=new THREE.PlaneGeometry(2.18,1.09);geo.rotateX(-Math.PI/2);
  // 양 옆에 나뭇가지를 두되 쟁반의 이동 통로는 비운다.
  for(const s of [-1,1]) for(const edge of [-1,1]){
    const branch=mesh(geo,mat,parent,2.01*s,y+.008,edge*(edge===1?2.35:2.79),false);
    branch.rotation.y=(s>0?Math.PI:0)+edge*s*.17;
    branch.renderOrder=1;
  }
}
export function lightWall(parent,z){
  const c=cvs(1024,512),g=c.getContext('2d'),r=seeded(94);
  for(let i=0;i<145;i++){
    const x=r()*1024,y=r()*512,sz=1+r()**4*6;
    g.save();g.translate(x,y);
    const glow=g.createRadialGradient(0,0,0,0,0,sz*2);
    glow.addColorStop(0,'#ffe89f55');glow.addColorStop(1,'#fcb34200');
    g.fillStyle=glow;g.fillRect(-4*sz,-4*sz,8*sz,8*sz);
    g.beginPath();g.fillStyle='#ffedb7';
    for(let j=0;j<8;j++){const a=j*Math.PI/4,l=j%2?sz*.32:sz*1.8;g.lineTo(Math.cos(a)*l,Math.sin(a)*l*1.28)}
    g.fill();g.restore();
  }
  mesh(new THREE.PlaneGeometry(8.5,4.25),new THREE.MeshBasicMaterial({map:tex(c),transparent:true,depthWrite:false}),parent,0,5.35,z+.03,false);
}
