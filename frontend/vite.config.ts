import { defineConfig } from 'vite'
export default defineConfig({
  server: { fs: { allow: ['..'] }, proxy: { '/events': 'http://localhost:3000' } }
})
