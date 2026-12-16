import { execFileSync } from 'node:child_process'
import { accessSync, chmodSync, constants, copyFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'

const cwd = new URL('../../', import.meta.url)
const network = 'qr-menu-loopback'
const project = 'qr-menu'
const exclude = 'storage-api,imgproxy,postgres-meta,studio,edge-runtime,logflare,vector,supavisor'

// Both start and status may print credentials. Never forward their output.
function run(bin, args, env = process.env) {
  return execFileSync(bin, args, { cwd, env, encoding: 'utf8', stdio: 'pipe', windowsHide: true })
}

export function supabase(args, env) {
  return run(process.execPath, ['node_modules/supabase/dist/supabase.js', ...args], env)
}

function docker(...args) {
  return run('docker', args).trim()
}

// Docker Desktop can ignore the bridge default. Scope explicit -p bindings to
// this CLI invocation, without changing the daemon or opening a Docker socket.
function startWithLoopback() {
  const dir = mkdtempSync(join(tmpdir(), 'dinevo-'))
  try {
    const windows = process.platform === 'win32'
    const binary = windows ? run('where.exe', ['$PATH:docker.exe']) : run('which', ['docker'])
    if (windows) {
      const compiler = join(process.env.SystemRoot, 'Microsoft.NET/Framework/v4.0.30319/csc.exe')
      run(compiler, ['/nologo', '/out:' + join(dir, 'docker.exe'), join('scripts', 'loopback', 'Docker.cs')])
    } else {
      copyFileSync(new URL('docker.sh', import.meta.url), join(dir, 'docker'))
      chmodSync(join(dir, 'docker'), 0o700)
      accessSync(join(dir, 'docker'), constants.X_OK)
    }
    const env = {
      ...process.env,
      DINEVO_DOCKER: binary.split(/\r?\n/)[0],
      PATH: dir + delimiter + process.env.PATH,
    }
    supabase(['start', '--network-id', network, '-x', exclude], env)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function bindings() {
  const ids = docker('ps', '--filter', 'label=com.supabase.cli.project=' + project, '-q')
  if (!ids) return []
  const rows = docker('inspect', '--format', '{{.Name}} {{json .NetworkSettings.Ports}}', ...ids.split(/\s+/))
  return rows.split(/\r?\n/).flatMap(row => {
    const [name, json] = row.split(' ')
    return Object.entries(JSON.parse(json)).flatMap(([port, addresses]) =>
      (addresses ?? []).map(({ HostIp, HostPort }) => `${name} ${port} ${HostIp}:${HostPort}`))
  }).sort()
}

const expected = [
  `/supabase_db_${project} 5432/tcp 127.0.0.1:45322`,
  `/supabase_inbucket_${project} 8025/tcp 127.0.0.1:45324`,
  `/supabase_kong_${project} 8000/tcp 127.0.0.1:45321`,
]

export function startSupabase() {
  const endpoint = docker('context', 'inspect', '--format', '{{.Endpoints.docker.Host}}')
  if (!/^(unix|npipe):\/\//.test(endpoint)) throw new Error('Este necesar un context Docker local.')

  const current = bindings()
  if (current.length && current.join('\n') !== expected.join('\n')) {
    // Replace legacy mappings or start a newly enabled service. A normal stop retains the database volume.
    supabase(['stop', '--project-id', project])
  }

  if (!docker('network', 'ls', '--format', '{{.Name}}').split(/\r?\n/).includes(network)) {
    docker('network', 'create', '--driver', 'bridge', '--opt',
      'com.docker.network.bridge.host_binding_ipv4=127.0.0.1', network)
  }
  const option = '{{index .Options "com.docker.network.bridge.host_binding_ipv4"}}'
  if (docker('network', 'inspect', '--format', option, network) !== '127.0.0.1') {
    throw new Error('Rețea Docker incompatibilă.')
  }

  let verified = false
  try {
    startWithLoopback()
    verified = bindings().join('\n') === expected.join('\n')
    if (!verified) throw new Error('Porturi Docker neașteptate.')
  } finally {
    if (!verified) supabase(['stop', '--project-id', project])
  }
}
