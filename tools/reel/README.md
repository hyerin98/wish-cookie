# 릴스 영상 촬영 도구 (배포에는 안 들어가요)
앱 시간을 가상 시계(vt.js)로 한 프레임씩 돌려서 끊김 없는 1080×1920 30fps 프레임을 찍어요.
GPU 있는 컴퓨터에서: `npm i playwright ffmpeg-static && npx playwright install chromium` 후 `node shoot-long.mjs real high` → frames-long/
music-long.wav = music.py로 만든 오르골 BGM (52.5초, 효과음 위치 맞춤)
