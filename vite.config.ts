import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  // An automatic build without these would publish a shop that cannot take orders, so stop it here.
  if (command === 'build' && process.env.CI && !(env.VITE_SUPABASE_URL && env.VITE_SUPABASE_KEY)) {
    throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_KEY in the build settings before publishing.')
  }
  return { plugins: [react()] }
})
