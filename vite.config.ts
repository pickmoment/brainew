import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  server: { watch: { ignored: ['**/release/**', '**/tests/*.log', '**/tests/*.png'] } },
  build: { rollupOptions: { output: { manualChunks: { phaser: ['phaser'] } } } },
})
