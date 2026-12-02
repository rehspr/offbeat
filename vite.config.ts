import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: process.env.OFFBEAT_BASE || '/offbeat/',
  plugins: [react()],
})
