import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

export default defineConfig({
  esbuild: { jsx: 'automatic' },
  plugins: [tailwindcss()],
  server: { proxy: { '/api': 'http://localhost:3001', '/health': 'http://localhost:3001' } }
})
