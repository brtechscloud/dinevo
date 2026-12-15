import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { spvPlugin } from './server/spv/plugin.ts'

export default defineConfig({
  plugins: [react(), spvPlugin()],
  server: { host: '127.0.0.1', port: 5178, strictPort: true },
})
