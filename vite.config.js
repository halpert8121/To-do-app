import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ command }) => ({
  plugins: [react()],
  // Online, the app lives at halpert8121.github.io/To-do-app/ instead of at the root.
  base: command === 'build' ? '/To-do-app/' : '/',
}))
