// A separate CLI project keeps start, migration history and stop away from qr-menu.
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createServer } from 'vite'

const root = new URL('../../', import.meta.url)
const cwd = new URL('../../.dinevo-local/', import.meta.url)
const supabase = new URL('supabase/', cwd)
const cli = fileURLToPath(new URL('node_modules/supabase/dist/supabase.js', root))
const exclude = 'storage-api,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor'

function run(exe, ...args) {
  return execFileSync(exe, args, { cwd, encoding: 'utf8', windowsHide: true, stdio: 'pipe' })
}
const command = (...args) => run(process.execPath, cli, ...args)

export function configuration() {
  const { API_URL, PUBLISHABLE_KEY } = JSON.parse(command('status', '-o', 'json'))
  if (API_URL !== 'http://127.0.0.1:46321' || !PUBLISHABLE_KEY?.startsWith('sb_publishable_')) throw new Error()
  return { url: API_URL, key: PUBLISHABLE_KEY }
}

async function start() {
  const config = JSON.parse(readFileSync(new URL('supabase/config.jsonc', root), 'utf8'))
  config.project_id = 'dinevo-chat'
  config.api.port = 46321
  config.db.port = 46322
  config.auth.site_url = 'http://127.0.0.1:5188'
  config.auth.additional_redirect_urls = ['http://localhost:5188']
  mkdirSync(supabase, { recursive: true })
  writeFileSync(new URL('config.jsonc', supabase), JSON.stringify(config, null, 2))
  if (process.argv.includes('--stop')) {
    command('stop', '--project-id', config.project_id)
    return
  }
  cpSync(new URL('supabase/migrations', root), new URL('migrations', supabase), { recursive: true })
  const network = 'dinevo-chat-loopback'
  if (!run('docker', 'network', 'ls', '--format', '{{.Name}}').split(/\r?\n/).includes(network)) {
    run('docker', 'network', 'create', '--driver', 'bridge', '--opt',
      'com.docker.network.bridge.host_binding_ipv4=127.0.0.1', network)
  }
  console.log('Pornesc Supabase dinevo-chat pe porturile 46321 și 46322.')
  command('start', '--network-id', network, '-x', exclude)
  const { url, key } = configuration()
  command('migration', 'up', '--local')
  process.env.VITE_SUPABASE_URL = url
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = key
  const vite = await createServer({ root: fileURLToPath(root), server: {
    port: 5188, strictPort: true,
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.dinevo-local/**'] },
    watch: { ignored: ['**/.dinevo-local/**'] },
  } })
  await vite.listen()
  vite.printUrls()
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  start().catch(error => {
    // CLI diagnostics may contain keys or database URLs.
    console.error('Pornire/oprire eșuată. Verifică Docker, CLI și porturile izolate.', error.code ?? error.status)
    process.exit(1)
  })
}
