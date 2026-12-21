import './fonts.js'
import './post.css'
import {scene} from './snow.js'
const params=new URLSearchParams(location.search)
const app=document.querySelector('#app')
const post=document.createElement('main')
async function start(){
  post.remove()
  app.hidden=false
  try {await import('./main.js')}
  catch(err){
    console.error(err)
    document.querySelector('#loader').hidden=true
    document.querySelector('#err').hidden=false
    document.querySelector('#errmsg').innerHTML='3D 오븐을 열 수 없어요. WebGL을 지원하는 브라우저에서 다시 시도해 주세요.<br><a href="./">우체국으로 돌아가기</a>'
  }
}
if(location.hash.startsWith('#c=')||['dev','webgl','q','reel','bake'].some(k=>params.has(k)))start()
else{
  app.hidden=true
  document.body.append(post)
  post.id='post'
  post.innerHTML=`<canvas aria-label="줄무늬 목도리를 두른 별 쿠키와 눈 내리는 마을"></canvas>
    <div class="poster">
      <div class="stamp">✦　한밤의 쿠키 우체국　✦</div>
      <h1>Wish Cookie</h1>
      <p>소원을 구워서, 마음을 보내요</p>
      <button id="make"><svg width="25" height="22" viewBox="0 0 26 22" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="3" width="24" height="17" rx="3"/><path d="M2 5l11 8L24 5"/></svg>소원 쿠키 굽기</button>
      <button id="watch">▶　10초 릴스 보기</button>
    </div>
    <button id="exitFilm" aria-label="영상 닫기" hidden>×</button>`
  const canvas=post.querySelector('canvas'),paint=scene(canvas),close=post.querySelector('#exitFilm')
  const quiet=matchMedia('(prefers-reduced-motion: reduce)')
  const music=new Audio('./bells.mp3')
  let from=null,raf
  function frame(now){
    const film=from!==null,t=film?(now-from)/1000:quiet.matches?0:now/1000
    if(film&&t>=10){toggle(false);return}
    paint(Math.max(0,t),film)
    if(film||!quiet.matches)raf=requestAnimationFrame(frame)
  }
  function resize(){
    cancelAnimationFrame(raf)
    const d=Math.min(2,devicePixelRatio)
    canvas.width=Math.round(canvas.clientWidth*d);canvas.height=Math.round(canvas.clientHeight*d)
    frame(performance.now())
  }
  function toggle(on){
    music.pause()
    if(on){music.currentTime=0;music.play().catch(()=>{})}
    post.classList.toggle('playing',on);close.hidden=!on
    from=on?performance.now():null
    resize()
    ;(on?close:post.querySelector('#watch')).focus({preventScroll:true})
  }
  post.querySelector('#watch').onclick=()=>toggle(true)
  close.onclick=()=>toggle(false)
  post.onkeydown=e=>{if(e.key==='Escape'&&from!==null)toggle(false)}
  post.querySelector('#make').onclick=()=>{
    removeEventListener('resize',resize);cancelAnimationFrame(raf);start()
  }
  addEventListener('resize',resize)
  resize()
  if(params.has('film'))toggle(true)
}
