import { defineConfig } from 'vite'
export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 160000, modulePreload: false },
  worker: { format: 'iife' },
})
