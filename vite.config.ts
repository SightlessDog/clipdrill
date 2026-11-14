import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The classroom server (npm run server) answers /api; see server/index.ts.
export default defineConfig({ plugins: [react()], server: { proxy: { '/api': 'http://localhost:8787' } } })
