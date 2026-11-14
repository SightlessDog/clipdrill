import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd())
  if (command === 'build' && env.VITE_FIREBASE_EMULATOR === '1') {
    console.warn('\n\x1b[41m\x1b[37m WARNING: VITE_FIREBASE_EMULATOR=1. This build talks to the local Firebase emulators (demo-clipdrill). Never deploy it. \x1b[0m\n')
  } else if (command === 'build' && !env.VITE_FIREBASE_API_KEY) {
    // Without Firebase config a production build still works, but its classroom pages say "not set up" (see .env.example).
    console.warn('\n\x1b[33mWARNING: VITE_FIREBASE_* is not set. The classroom in this build is switched off. See .env.example.\x1b[0m\n')
  }
  return { plugins: [react()] }
})
