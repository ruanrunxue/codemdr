import { defineConfig } from 'vite'
import tailwind from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
export default defineConfig({
  plugins: [tailwind()],
  resolve: { alias: { '@': fileURLToPath(new URL('./web', import.meta.url)) } },
})
