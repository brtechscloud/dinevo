import { fileURLToPath } from 'node:url'
import { mkdir, writeFile } from 'node:fs/promises'
import { build } from 'vite'
import react from '@vitejs/plugin-react'

const out = new URL('../../.dinevo-local/', import.meta.url)
const result = await build({
  configFile: false, plugins: [react()], logLevel: 'error',
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    write: false,
    lib: { entry: fileURLToPath(new URL('widget/main.tsx', import.meta.url)), name: 'Dinevo', formats: ['iife'] },
  },
})
const files = (Array.isArray(result) ? result : [result]).flatMap(out => out.output)
const css = files.find(item => item.fileName.endsWith('.css')).source
const js = files.find(item => item.type === 'chunk').code.replace(/<\/script/gi, '<\\/script')
await mkdir(out, { recursive: true })
await writeFile(new URL('widget.html', out), `<!doctype html><html lang="ro"><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1"><title>dinevo.ro</title>
  <style>${css}</style><main class="dv"></main><div role="alert" id="feedback"></div><script>${js}</script></html>`)
console.log('Componenta MCP Apps a fost construită.')
