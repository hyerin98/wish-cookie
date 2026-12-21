import { defineConfig } from 'vite';

// 모든 브라우저가 woff2를 읽으니 woff 대체 파일은 빼서 배포 파일 수를 절반으로
const woff2Only = {
  name: 'woff2-only',
  enforce: 'pre',
  transform(code, id) {
    if (id.includes('@fontsource') && id.endsWith('.css')) return code.replace(/,\s*url\([^)]+\.woff\)\s*format\(['"]woff['"]\)/g, '');
  }
};
// VITE_FONTS=cdn 빌드: 글꼴 파일 없이 Google Fonts를 써요 (Claude 아티팩트 미리보기용)
const cdnFonts = {
  name: 'cdn-fonts',
  transformIndexHtml(html) {
    if (process.env.VITE_FONTS !== 'cdn') return html;
    return html.replace('</head>', '<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@1,500;1,600&family=Gowun+Batang:wght@400;700&family=Gowun+Dodum&family=Jua&display=swap" rel="stylesheet">\n</head>');
  }
};

export default defineConfig({
  base: './',
  plugins: [woff2Only, cdnFonts],
  server: { host: true },
  build: {
    target: 'es2022', // top-level await (WebGPU 초기화)
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      input: { main: 'index.html', compare: 'compare.html' },
      output: { manualChunks: (id) => (id.includes('node_modules/three') ? 'three' : undefined) }
    }
  }
});
