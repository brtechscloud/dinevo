import { isIPv4 } from 'node:net'
import { build, createServer, preview } from 'vite'
import { startSupabase, supabase } from './loopback/start.mjs'

let hint = 'Verifică dacă Docker rulează local și dacă sunt disponibile porturile 45321, 45322 și 45324. Sunt permise doar legăturile pe 127.0.0.1.'
try {
  console.log('Pornesc Supabase local. Prima pornire poate dura câteva minute.')
  startSupabase()

  hint = 'Verifică serviciile Supabase locale și configurația din supabase/config.jsonc.'
  const { API_URL, PUBLISHABLE_KEY } = JSON.parse(supabase(['status', '-o', 'json']))
  if (API_URL !== 'http://127.0.0.1:45321' || !PUBLISHABLE_KEY?.startsWith('sb_publishable_')) {
    throw new Error('Configurație locală neașteptată.')
  }

  // Supabase CLI 3 applies only pending local migrations by default.
  hint = 'Migrarea locală a eșuat. Verifică rezultatul comenzii npx supabase migration up.'
  supabase(['migration', 'up'])

  process.env.VITE_SUPABASE_URL = API_URL
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = PUBLISHABLE_KEY
  const host = process.argv[2]
  if (host) {
    hint = 'Folosește IP-ul privat al calculatorului și un port 5179 liber.'
    if (!isIPv4(host) || !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) throw new Error()
    const origin = 'http://' + host + ':5179'
    process.env.VITE_MENU_ORIGIN = origin
    // Serve only the built guest UI over LAN. No Vite source tree or Auth proxy.
    const options = { mode: 'phone', build: { outDir: 'node_modules/.cache/qr-phone' } }
    const guestRpc = '^/rest/v1/rpc/(' + [
      'service_point', 'request_service', 'service_status', 'join_visit', 'order_options',
      'guest_order_state', 'add_cart_item', 'set_cart_quantity', 'place_order',
      'reservation_options', 'request_reservation', 'reservation_status',
      'reservation_plan', 'answer_reservation',
      'menu_availability',
      'media_thumbnails', 'point_gallery', 'media_image',
    ].join('|') + ')$'
    const guestRpcPath = new RegExp(guestRpc)
    await build({ ...options, define: { 'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(origin) } })
    const guest = await preview({
      ...options,
      preview: {
        host, port: 5179, strictPort: true, cors: false,
        proxy: {
          '^/rest/v1/menus[?]': { target: API_URL, changeOrigin: true },
          [guestRpc]: { target: API_URL, changeOrigin: true },
        },
      },
      plugins: [{
        name: 'guest-only',
        configurePreviewServer(server) {
          server.middlewares.use((req, res, next) => {
            if (req.method === 'POST' && guestRpcPath.test(req.url)) return next()
            if (req.method === 'GET' || req.method === 'HEAD') return next()
            res.writeHead(405).end()
          })
        },
      }],
    })
    guest.printUrls()
  }
  hint = 'Verifică portul 5178.'
  const vite = await createServer()
  await vite.listen()
  vite.printUrls()
} catch {
  console.error('Pornirea locală a eșuat.', hint)
  process.exit(1)
}
