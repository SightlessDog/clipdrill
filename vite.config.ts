import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ command, mode }) => {
  // Without Firebase config a production build still works, but its classroom pages say "not set up" (see .env.example).
  if (command === 'build' && !loadEnv(mode, process.cwd()).VITE_FIREBASE_API_KEY) {
    console.warn('\n\x1b[33mWARNING: VITE_FIREBASE_* is not set. The classroom in this build is switched off. See .env.example.\x1b[0m\n')
  }
  return { plugins: [react()] }
})
