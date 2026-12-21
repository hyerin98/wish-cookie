import { st, strokePath, INKS, snapshot, ictx, TW } from './icing.js';
import { ck, refresh } from './cookie.js';

// 모든 장식을 손그림과 같은 좌표로 기록해 이전 링크 형식과 호환한다.
function pipe(c,w,...p) {
  p=p.map(Math.round);
  strokePath(p,INKS[c][1],w);
  st.ops.push({t:'s',c,w,p});
}
function smile(x,y,k,wink) {
  for(const s of [-1,1]) {
    const u=x+72*s*k;
    if(wink && s>0) pipe(0,16*k,u-17*k,y,u,y-12*k,u+17*k,y);
    else {
      pipe(0,36*k,u,y-14*k,u,y+5*k);
      pipe(2,11*k,u-5*k,y-13*k);
    }
    pipe(1,22*k,x+111*s*k,y+37*k,x+136*s*k,y+37*k);
  }
  pipe(0,15*k,x-24*k,y+22*k,x-14*k,y+32*k,x,y+36*k,x+14*k,y+32*k,x+24*k,y+22*k);
}
export function decorate(shape,variant=0,replace=false){
  if(replace){
    snapshot();
    st.ops.push({t:'clr'});
    ictx.clearRect(0,0,TW,TW);
  }
  const ribbon=variant===1?3:1;
  if(shape!=='free'){
    const line=[];
    for(const [x,y] of ck.outline) line.push(512+817*x/ck.S,512-817*y/ck.S);
    pipe(2,16,...line,...line.slice(0,2));
  }
  if(variant===2){
    for(let i=0;i<6;i++){
      const a=Math.PI*i/3,x=Math.cos(a),y=Math.sin(a);
      pipe(2,19,512,512,512+150*x,512+150*y);
      for(const s of [-1,1])pipe(2,16,512+86*x,512+86*y,512+124*x-40*s*y,512+124*y+40*s*x);
      pipe(4,23,512+178*x,512+178*y);
    }
    pipe(1,48,512,512);
  }else if(shape==='person'){
    smile(512,190,.63,variant);
    pipe(ribbon,36,431,340,512,365,593,340);
    for(let i=0;i<3;i++)pipe(i%2?4:ribbon,41,512,450+i*77);
  }else if(shape==='tree'){
    for(let i=0;i<3;i++){
      const dx=64+60*i,y=257+i*153;
      pipe(3,32,512-dx,y,512,y+34,512+dx,y);
      for(let j=-1;j<=1;j++)pipe(j===0?4:1,32,512+j*dx*.75,y+52-Math.abs(j)*24);
    }
    pipe(4,37,512,178);
  }else{
    const x=shape==='mitten'?448:512;
    smile(x,475,shape==='mitten'?.82:1,variant);
    pipe(ribbon,50,x+85,601,x+129,677);
    pipe(ribbon,55,x-132,569,x-68,590,x,596,x+68,590,x+132,569);
    for(let i=-2;i<=2;i++){
      const u=x+i*53,y=596-i*i*4;
      pipe(2,13,u-8,y+18,u+8,y-18);
    }
    pipe(2,13,x+102,655,x+131,640);
    if(shape==='wish'||shape==='star'||shape==='round'){
      pipe(3,32,513,337,478,302);pipe(3,30,520,332,541,286);
      pipe(1,34,503,333);pipe(1,33,535,338);pipe(1,32,520,356);
    }
  }
  refresh();
}
