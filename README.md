# Wish Cookie · 소원 쿠키 굽기

쿠키 모양을 고르고, 아이싱으로 꾸미고, 속에 소원 쪽지를 넣어 오븐에 구운 뒤 링크로 친구에게 보내는 크리스마스 인터랙티브 웹이에요.
받는 사람은 오븐을 열고, 마이크에 후~ 불어 식히고, 쿠키를 쪼개서 쪽지를 꺼내요.

- Three.js r187 `WebGPURenderer` + TSL (WebGPU가 없으면 자동으로 WebGL2)
- 서버·로그인·DB 없음: 쿠키 데이터는 링크 `#c=` 뒤에 압축되어 들어가요
- 빌드 도구: Vite, 프레임워크 없음 (Vanilla JS)

## 빠른 시작

```bash
npm ci            # package-lock.json 그대로 설치 (버전 고정)
npm run dev       # http://localhost:5173  (같은 와이파이의 휴대폰은 표시되는 Network 주소로)
npm run build     # dist/ 에 배포용 파일
npm run preview   # 빌드 결과를 http://localhost:4173 에서 확인
```

Node 20 이상이 필요해요. 마이크는 **HTTPS 또는 localhost**에서만 동작해요. 휴대폰에서 마이크를 테스트하려면 배포 주소(HTTPS)로 열어주세요.

## 주소 옵션

| 옵션 | 설명 |
|---|---|
| `?reel` | 9:16 릴스 촬영 모드 (PC에서 세로 영상 찍기, 배지 숨김, 인스타 UI 안전 영역) |
| `?dev` | 개발용 조절 패널 (조명·AO·DOF·bloom·쿠키·아이싱·카메라). 값은 브라우저에 저장되고 "프리셋 복사"로 `src/core/params.js`에 붙여요 |
| `?q=ultra\|high\|medium\|low` | 화질 단계 고정 (ultra = SSAO 포함, 가장 무거움) |
| `?webgl` | WebGL2로 강제 (폴백 확인용) |
| `?clean` | 배지 등 개발 정보 숨김 |
| `compare.html` | 이전 버전(v4 단일 HTML)과 새 버전을 같은 비율로 나란히 비교 |

## 폴더 구조

```
index.html            앱 화면 뼈대
compare.html          이전/새 버전 비교 페이지
public/legacy/        v4 단일 HTML 백업 (비교용)
docs/DESIGN.md        현재 코드·레퍼런스 분석, 개선 방향, 기술 선택
src/
  main.js             시작, 렌더 루프, 백그라운드 처리
  styles.css          UI 디자인 토큰과 레이아웃 (세로/가로/릴스)
  core/               렌더러·화질 단계(renderer), 주소 옵션(env), 수치 프리셋(params), 도구(utils)
  scene/              조명(lighting), 부엌 공간(kitchen), 오븐(oven), 쟁반(tray), 반응형 카메라(camera)
  cookie/             쿠키 모양(shapes), 높이맵·TSL 재질(cookie), 아이싱 캔버스(icing)
  fx/                 GPU 격자(grids), compute 입자: 김·먼지·눈·슈가·녹는 아이싱·부스러기(particles)
  render/post.js      후처리: SSAO, bloom, DOF, AgX, MSAA/FXAA
  app/                화면 흐름(flow), 레이아웃(layout), 공유 링크(share), 마이크(mic), 카드 이미지(card)
  ui/icons.js         선 아이콘
  dev/panel.js        개발 패널 (?dev 일 때만 로드)
```

## 배포

`npm run build` 결과물(`dist/`)은 정적 파일이라 어디든 올릴 수 있어요. 마이크 때문에 HTTPS 호스팅을 써주세요.

- **GitHub Pages**: 저장소 Settings → Pages → Source를 "GitHub Actions"로 두고, Actions 탭에서 `Deploy to GitHub Pages`를 실행하세요 (`.github/workflows/deploy.yml`). 무료 계정은 저장소가 공개여야 Pages를 쓸 수 있어요.
- **Netlify / Cloudflare Pages / Vercel**: 빌드 명령 `npm run build`, 출력 폴더 `dist`.

`vite.config.js`의 `base: './'` 덕분에 하위 경로(`/wish-cookie/`)에 올려도 동작해요.

## 지원 환경

| 환경 | 렌더러 | 비고 |
|---|---|---|
| Chrome / Edge (Windows, Mac) | WebGPU | high |
| Safari 26+ (Mac, iPhone) | WebGPU | iPhone은 medium |
| Firefox, 예전 Safari | WebGL2 | medium/low, 부스러기 쌓기는 바닥에만 |

GPU 기기가 끊기면 자동으로 `?webgl`로 다시 열어요. 프레임이 3초 평균 40fps 아래면 해상도를 단계적으로 낮춰요.
