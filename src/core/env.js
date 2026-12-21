// 주소창 옵션 (일반 사용자에게는 보이지 않아요)
//  ?webgl   WebGL2로 강제          ?q=ultra|high|medium|mobile|low  화질 단계 고정
//  ?reel    9:16 릴스 촬영 모드     ?dev       개발용 조절 패널
//  ?clean   배지 등 개발 정보 숨김
const q = new URLSearchParams(location.search);
export const FLAGS = {
  webgl: q.has('webgl'),
  reel: q.has('reel'),
  dev: q.has('dev'),
  clean: q.has('clean') || q.has('reel'),
  quality: q.get('q')
};
export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const isTouch = matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 900);
