import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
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
