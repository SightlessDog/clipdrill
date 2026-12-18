import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { execSync } from 'node:child_process'
import { sentryVitePlugin } from '@sentry/bundler-plugins/vite'

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd())
  if (command === 'build' && env.VITE_FIREBASE_EMULATOR === '1') {
    console.warn('\n\x1b[41m\x1b[37m WARNING: VITE_FIREBASE_EMULATOR=1. This build talks to the local Firebase emulators (demo-clipdrill). Never deploy it. \x1b[0m\n')
  } else if (command === 'build' && !env.VITE_FIREBASE_API_KEY) {
    // Without Firebase config a production build still works, but its classroom pages say "not set up" (see .env.example).
    console.warn('\n\x1b[33mWARNING: VITE_FIREBASE_* is not set. The classroom in this build is switched off. See .env.example.\x1b[0m\n')
  }
  // The release name for error reports: the commit, with "-dirty" when the build has uncommitted changes.
  let release = 'unknown'
  try { release = execSync('git describe --always --dirty').toString().trim() } catch { /* no git: keep "unknown" */ }
  // Source maps for readable error reports: uploaded to Sentry and removed from the build output. Without
  // SENTRY_AUTH_TOKEN (in .env, never committed) the plugin uploads nothing and the build has no source maps.
  const sentry = sentryVitePlugin({ org: 'elyess', project: 'clipdrill', authToken: loadEnv(mode, process.cwd(), '').SENTRY_AUTH_TOKEN, release: { name: release }, telemetry: false })
  return { plugins: [react(), sentry], define: { __RELEASE__: JSON.stringify(release) } }
})
