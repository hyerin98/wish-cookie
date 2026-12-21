// The same scene is rendered at display resolution and at 1080 × 1920 for the film.
const tau=Math.PI*2, {sin,cos}=Math, cream='#fff6d9', gold='#ffd47a', red='#da3541'
const clamp=x=>Math.min(1,Math.max(0,x))
function random(seed){
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}
export function scene(canvas){
  let c=canvas.getContext('2d'), scale, width, height, bg, biscuit
  function layer(w,h,draw){
    const el=document.createElement('canvas'), old=c
    el.width=w;el.height=h;c=el.getContext('2d');draw();c=old;return el
  }
  function group(x,y,a,k,draw){
    c.save();c.translate(x,y);c.rotate(a);c.scale(k,k);draw();c.restore()
  }
  function path(d,fill,line,w){
    const p=typeof d==='string'?new Path2D(d):d
    if(fill){c.fillStyle=fill;c.fill(p)}
    if(line){c.lineWidth=w;c.strokeStyle=line;c.lineJoin=c.lineCap='round';c.stroke(p)}
    return p
  }
  function dot(x,y,r,f,ry=r){
    let p=new Path2D();p.ellipse(x,y,r,ry,0,0,tau);path(p,f)
  }
  function box(x,y,w,h,f,r=0){
    const p=new Path2D();p.roundRect(x,y,w,h,r);path(p,f);return p
  }
  function grad(y,h,...colors){
    const g=c.createLinearGradient(0,y,0,y+h)
    colors.forEach((f,i)=>g.addColorStop(i/(colors.length-1),f));return g
  }
  function glow(x,y,r,f){
    const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,f);g.addColorStop(1,f.slice(0,7)+'00');dot(x,y,r,g)
  }
  function spark(x,y,r,f){
    group(x,y,0,r/10,()=>path('M0 -14 Q1 -1 10 0 Q1 1 0 14 Q-1 1 -10 0 Q-1 -1 0 -14',f))
  }
  function village(){
    let rnd=random(29),w=width/scale+80
    box(-w/2,-height/scale,w,height*2/scale,grad(-430,860,'#07192e','#154663','#5897aa','#123550'))
    glow(0,0,340,'#6cd5d966')
    for(let i=0;i<w*.3;i++){
      let x=(rnd()-.5)*w,y=rnd()*620-430
      if(i%9===0)spark(x,y,2+rnd()*3,'#ffdf91')
      else dot(x,y,.3+rnd(),cream)
    }
    for(let j=0;j<3;j++){
      const y0=180+j*82
      for(let i=-Math.ceil(w/150);i<=w/150;i++){
        let x=i*76+j*25,y=y0+cos(x*.012+j*.6)*39+rnd()*38
        group(x,y,0,.68+j*.27,()=>{
          if(rnd()<.5){
            for(let k=0;k<4;k++)group(0,20*k,0,.65+k*.18,()=>{
              path('M0 -68L-32 0Q0 9 32 0Z',['#41718a','#174862','#092f47'][j])
              path('M0 -70L-27 -10Q-12 -9 -6 -20Q4 -6 25 -14Z','#d6edf2')
            })
          }else{
            box(-30,-14,60,95,['#50859b','#314f65','#883f43'][j])
            box(12,-56,9,32,'#613946');box(10,-58,13,5,cream,2)
            path('M-36 -13L0 -59L36 -13Z','#263850')
            path('M-36 -13L0 -59L36 -13',null,'#fff4dd',8)
            dot(0,-30,5,gold)
            for(let b of [-16,15]){
              glow(b,9,30,'#ffb04699');box(b-7,-2,14,21,'#ffdb86',2)
              path('M'+b+' -2v21m-7 -12h14',null,'#965844',1.6)
            }
          }
        })
      }
      for(let x=-w/2;x<w/2+140;x+=100)dot(x,y0+166+cos(x*.011)*29,154,['#8db6c6','#c9e4ea','#ecf5f5'][j],120)
    }
    for(let i=0;i<w*42;i++)dot((rnd()-.5)*w,rnd()*860-430,rnd()*.8,'#ffffff0e')
  }
  function cookie(){
    let rnd=random(122)
    const star='M-26 -142 Q0 -196 26 -142 L55 -85 Q59 -77 71 -75 L136 -65 Q193 -56 151 -13 L104 32 Q97 39 99 51 L110 116 Q120 171 68 145 L10 115 Q0 110 -10 115 L-68 145 Q-120 171 -110 116 L-99 51 Q-97 39 -104 32 L-151 -13 Q-193 -56 -136 -65 L-71 -75 Q-59 -77 -55 -85Z'
    group(0,10,0,1,()=>path(star,'#7e321a','#642819',5))
    path(star,grad(-150,300,'#ffce7b','#e7913e','#bc5b20'),'#ae4f1a',6)
    c.save();c.clip(new Path2D(star))
    for(let i=0;i<14500;i++){
      const x=rnd()*350-175,y=rnd()*350-175,r=rnd()**5*2+.26
      dot(x,y+r*.6,r,'#fff2b839');dot(x,y,r,'#78290429')
    }
    c.restore()
    function icing(d,color,w){
      c.shadowColor='#752709a0';c.shadowBlur=6;c.shadowOffsetY=7
      path(d,null,color,w);c.shadowColor='transparent'
      group(0,-w*.22,0,1,()=>path(d,null,'#ffffff55',w*.28))
    }
    group(0,1,0,.855,()=>icing(star,cream,10))
    for(const s of [-1,1]){
      dot(s*62,9,18,'#ee6550',10)
      dot(s*38,-10,10,'#512216',14);dot(s*38-3,-15,3,cream)
      dot(s*65,6,3,'#ffb795')
    }
    icing('M-12 6Q0 23 12 6','#552416',6)
    icing('M53 61Q67 86 83 102',red,31)
    icing('M64 78l20 -14M76 93l18 -13',cream,6)
    icing('M-80 44Q0 82 80 44',red,32)
    for(let i=-3;i<=3;i++){
      const x=22*i,y=63-x*x*.003
      group(x,y,-x*.006,1,()=>icing('M-5 11L5 -11',cream,7))
    }
    group(-10,-106,-.3,1,()=>{
      path('M0 0Q-32 6 -44 -25Q-8 -35 0 0M0 0Q-3 -39 26 -42Q33 -9 0 0','#136153','#093f38',2)
      for(let [x,y] of [[-10,-8],[9,-6],[-2,7]]){
        dot(x,y,11,'#b62230');dot(x,y-2,10,'#ee3942');dot(x-3,y-6,3,'#ffa896')
      }
    })
  }
  function resize(){
    width=canvas.width;height=canvas.height;scale=Math.min(width/435,height/854)
    bg=layer(width,height,()=>{c.translate(width/2,height/2);c.scale(scale,scale);village()})
    biscuit=layer(1140,1140,()=>{c.translate(570,570);c.scale(3,3);cookie()})
  }
  function words(txt,y,size,font='Jua',color=cream){
    c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;c.font=font==='Fredoka'||font==='Gaegu'?'bold '+size+'px '+font:size+'px '+font
    c.fillText(txt,0,y,400)
  }
  function draw(t,film=false){
    if(width!==canvas.width||height!==canvas.height)resize()
    c.drawImage(bg,0,0); c.save();c.translate(width/2,height/2);c.scale(scale,scale)
    const rnd=random(92), w=width/scale, h=height/scale
    const split=film?clamp((t-4.2)*1.65):0, open=1-(1-split)**3
    const pulse=film?sin(t*6)*.04:0
    glow(0,0,232,'#ffe4a03f')
    for(let i=0;i<120;i++){
      const x=(rnd()-.5)*w+sin(t+i)*9,y=(rnd()*h+t*(14+rnd()*33))%h-h/2
      if(Math.abs(x)>150||Math.abs(y)>167)dot(x,y,rnd()*2.4+.4,'#ffffffac')
    }
    for(let i=0;i<9;i++){
      const a=i*tau/9+t*.08
      spark(cos(a)*185,sin(a)*179,7+sin(t*3+i)*4,gold)
    }
    const shake=film&&t>3.65&&t<4.2?sin(t*75)*7:0
    group(shake,5+sin(t*2)*7,-.1+sin(t*1.7)*.055,1+pulse,()=>{
      for(let side of (split?[-1,1]:[0])){
        group(side*open*169,open*66,side*open*.5,1,()=>{
          if(side)c.clip(new Path2D('M0 -200L-14 -75L9 -41L-7 10L16 43L-15 84L4 200H'+(side*200)+'V-200Z'))
          c.shadowColor='#07162688';c.shadowBlur=scale*18;c.shadowOffsetY=scale*17
          c.drawImage(biscuit,-190,-190,380,380)
        })
      }
    })
    if(!film){c.restore();return}
    if(split){
      const elapsed=t-4.2
      for(let i=0;i<88;i++){
        let a=rnd()*tau,r=elapsed*(80+440*rnd())
        spark(cos(a)*r,sin(a)*r+elapsed**2*203,2+rnd()*8,i%2?gold:cream)
      }
      group(0,-12,-.04,open,()=>{
        box(-177,-105,354,220,'#80402266',9)
        box(-177,-112,354,220,cream,9)
        c.setLineDash([9,6]);path('M-165 -100H165V96H-165Z',null,'#cb4941',2)
        words('Dear. 너에게',-66,24,'Gaegu','#ad3236')
        words('내년에도 첫눈 오면',-12,36,'Gaegu','#392839')
        words('나랑 제일 먼저 걷자.',31,36,'Gaegu','#392839')
        words('♥',76,22,'Jua',red)
      })
    }
    words('Wish Cookie',-293,31,'Fredoka',gold)
    words(t<2.1?'이 쿠키 속에':t<4.2?'내가 숨긴 말은?':'',-221,44)
    if(t>=2.1&&t<4.2)box(-114,191,228,48,'#0b294acc',24);if(t>=2.1&&t<4.2)words('톡, 둘로 쪼개 봐!',217,30,'Gaegu')
    c.shadowColor='#061c36';c.shadowBlur=scale*7;c.shadowOffsetY=scale*2; if(t>7.4)box(-178,174,356,55,'#0b294ae6',28);if(t>7.4)words('첫눈이 오면 누가 생각나?',201,31)
    if(t>9.65){c.globalAlpha=clamp((t-9.65)*3);box(-w/2,-h/2,w,h,cream)}
    c.restore()
  }
  return draw
}

