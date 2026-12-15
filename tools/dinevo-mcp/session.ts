import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { z } from 'zod'
import { authenticate, signOut } from '../../src/features/auth/api'
import { listVenues, loadBoard } from '../../src/features/service/api'
import type { Board, Venue } from '../../src/shared/workspace'
import { Invitation } from './admin'
import { clients, db, newClient } from './client'
import type { Context, Operation, Proposal } from './operation'

export const origin = 'http://127.0.0.1:5188'
type Location = { name: string, slug: string, organization?: string, role?: string }
function destination(v: Venue, venues: Venue[]): Location {
  const identical = venues.some(other => other.slug !== v.slug && other.name === v.name &&
    other.address === v.address && other.organization === v.organization)
  const name = [v.name, v.address, identical ? v.slug : ''].filter(Boolean).join(' · ')
  return { name, slug: v.slug, organization: v.organization, role: v.role }
}
type Reply = {
  action: string
  status: 'session' | 'choose' | 'read' | 'clarify' | 'review' | 'saved' | 'cancelled' | 'error'
  location?: Location
  local: string
  url?: string
  proposal?: number
  message?: string
  preview?: unknown
  result?: unknown
}
export type Output = { data: Reply, widget?: Record<string, unknown> }
type Pending = {
  op: Operation
  args: unknown
  data: Reply
  requestId: string
  proof: string
  until: number
}

export function message(e: unknown) {
  if (e instanceof z.ZodError) return 'Verifică datele pentru ' + e.issues.map(i => i.path.join('.')).join(', ')
  // Do not forward exceptions from SDKs, network requests or the operating system.
  if (e instanceof Error && e.name === 'Error' && e.message && !/https?:|[\\/]|sb_|Bearer |eyJ/.test(e.message)) {
    return e.message.slice(0, 400)
  }
  return 'Operațiune neconfirmată. Verifică sesiunea, locația și datele curente.'
}

export class Session {
  readonly client
  readonly files = new Map<string, File>()
  readonly memory = new Map<string, Map<string, string>>()
  readonly cookie = randomUUID()
  readonly csrf = randomUUID()
  private user?: string
  private number = 0
  private busy = false
  private pending?: Pending
  latest?: Reply
  invitation?: string
  invite?: string
  browser = false
  closed = false
  touched = Date.now()

  constructor(readonly local: string, config: { url: string, key: string }, readonly demo = false) {
    this.client = newClient(config.url, config.key)
  }

  // Serialise changes of identity, draft replacement and the whole confirmation
  // (including the second read). Never queue or retry a mutation automatically.
  async run<T>(task: () => Promise<T>) {
    if (this.closed) throw new Error('Sesiunea s-a închis. Repornește conexiunea MCP.')
    if (this.busy) throw new Error('O altă operațiune este în curs. Verifică rezultatul.')
    this.busy = true
    this.touched = Date.now()
    try {
      return await clients.run(this.client, task)
    } finally {
      this.busy = false
    }
  }

  close() {
    if (this.closed) return
    this.closed = true
    this.files.clear()
    this.memory.clear()
    this.invitation = this.invite = this.pending = this.latest = undefined
    if (this.user) void clients.run(this.client, signOut).catch(() => {})
  }

  get authenticated() { return !!this.user }

  async connect(email: string, password: string, register: boolean) {
    if (this.browser) throw new Error('Această conexiune este deja asociată.')
    if (email) {
      const status = await authenticate(email, password, register ? { redirectTo: origin + '/servire' } : undefined)
      if (status !== 'signed-in') throw new Error('Confirmă contul înainte de conectare.')
      const { data } = await db.auth.getUser()
      if (!data.user) {
        this.close()
        throw new Error('Autentificare neconfirmată.')
      }
      this.user = data.user.id
      this.memory.clear()
      this.pending = this.latest = undefined
    }
    this.browser = true
  }

  async venues() {
    if (!this.user) return []
    const { data, error } = await db.auth.getUser()
    if (error || data.user?.id !== this.user) throw new Error('Sesiunea contului a expirat. Reconectează serverul.')
    return listVenues(AbortSignal.timeout(15000))
  }

  async info(): Promise<Output> {
    const venues = await this.venues()
    return { data: { action: 'dinevo_session', status: 'session', local: this.local,
      message: this.user ? 'Cont conectat.' : 'Oaspete. Pentru acces privat intră în cont pe pagina locală.',
      result: { authenticated: !!this.user, files: [...this.files.keys()],
        venues: venues.map(v => ({ ...v, url: origin + '/servire/' + v.slug })) } } }
  }

  private async scope(op: Operation, selected: string | undefined, requestId: string, pin?: string) {
    const signal = AbortSignal.timeout(25000)
    const venues = await this.venues()
    if (op.access !== 'public' && !this.user) throw new Error('Intră în cont prin dinevo_session.')
    let venue: Venue | undefined
    let location: Location | undefined
    if (op.access === 'public') {
      if (!selected) throw new Error('Indică slug din adresa meniului sau din QR.')
      const { data } = await db.from('menus').select('name,slug').eq('slug', selected).abortSignal(signal).maybeSingle()
      if (!data) throw new Error('Locație inexistentă.')
      location = data
    } else if (op.access !== 'account') {
      if (!selected && venues.length > 1) return { choices: venues }
      venue = selected ? venues.find(v => v.slug === selected) : venues[0]
      if (!venue || (op.access === 'admin' && venue.role !== 'admin')) {
        throw new Error('Nu ai acces la această operațiune în locația aleasă.')
      }
      location = destination(venue, venues)
    } else if (selected) throw new Error('Operațiunea ține de cont. Omite slug.')
    const slug = location?.slug ?? ''
    let board: Promise<Board> | undefined
    const memory = this.memory.get(slug) ?? new Map<string, string>()
    this.memory.set(slug, memory)
    const ctx: Context = {
      slug, venue, origin, signal, requestId, memory,
      board: () => board ??= loadBoard(slug, signal),
      file: async name => {
        const file = this.files.get(name)
        if (!file) throw new Error('Încarcă fișierul pe pagina locală a sesiunii și folosește doar numele lui.')
        return file
      },
      secret: name => {
        const value = name === 'invite' ? this.invite : pin
        if (!value) throw new Error('Completează codul numai pe pagina locală.')
        return value
      },
    }
    const route = op.section.startsWith('#') ? '/servire/' + slug + op.section : op.section.replace(':slug', slug)
    return { ctx, location, url: origin + route }
  }

  private canUseWidget(op: Operation) {
    return !['join_visit', 'create_staff_link', 'join_staff'].includes(op.name)
  }

  async call(op: Operation, slug: string | undefined, args: unknown): Promise<Output> {
    if (op.prepare) this.pending = this.latest = this.invitation = undefined
    const requestId = randomUUID()
    const { ctx, location, url, choices } = await this.scope(op, slug, requestId)
    const common = { action: op.name, location, url, local: this.local }
    if (!ctx) return { data: { ...common, status: 'choose', message: 'Alege explicit locația înainte de a continua.',
      result: choices.map(v => destination(v, choices)) },
      widget: { args, requiresAdmin: op.access === 'admin' } }
    if (op.read) return { data: { ...common, status: 'read', result: await op.read(ctx, args) } }
    const { preview, execute, ingredients } = await op.prepare!(ctx, args)
    if (!execute) return { data: { ...common, status: 'clarify', preview }, widget: { ingredients } }
    const proposal = ++this.number
    const data: Reply = { ...common, status: 'review', preview, proposal,
      message: 'Verifică datele și confirmă personal în componentă sau pe pagina locală în 5 minute. Apoi cere action_result.' }
    const proof = randomUUID()
    this.pending = { data, args, op, requestId, proof, until: Date.now() + 300000 }
    this.latest = data
    return { data, widget: { ingredients, proof: this.canUseWidget(op) ? proof : undefined } }
  }

  async result(proposal: number): Promise<Output> {
    const data = this.latest
    if (data?.proposal !== proposal) throw new Error('Propunere înlocuită sau inexistentă.')
    const venues = await this.venues()
    const location = data.location
    if (location?.role && !venues.some(v => v.slug === location.slug && v.role === location.role)) {
      this.latest = this.pending = this.invitation = undefined
      throw new Error('Accesul la locație s-a schimbat.')
    }
    if (this.pending && this.pending.until < Date.now()) {
      this.pending = undefined
      this.latest = { ...data, status: 'cancelled', message: 'Propunere expirată.' }
    }
    return { data: this.latest! }
  }

  async decide(proposal: number, accept: boolean, source: { proof: string } | { browser: true, pin?: string }): Promise<Output> {
    const current = this.pending
    if (!current || current.data.proposal !== proposal) throw new Error('Propunere deja procesată sau înlocuită. Verifică action_result.')
    const { op, data, args, requestId } = current
    if ('proof' in source && (!this.canUseWidget(op) || current.proof !== source.proof)) {
      throw new Error('Confirmare invalidă.')
    }
    await this.result(proposal)
    if (!this.pending) return { data: this.latest! }
    this.pending = undefined
    if (!accept || Date.now() > current.until) {
      this.latest = { ...data, status: 'cancelled', message: accept ? 'Propunere expirată.' : 'Propunere anulată.' }
      return { data: this.latest }
    }
    try {
      const { ctx, location } = await this.scope(op, data.location?.slug, requestId, 'pin' in source ? source.pin : undefined)
      if (!ctx || !isDeepStrictEqual(location, data.location)) throw new Error('Locația sau accesul s-a schimbat.')
      const checked: Proposal = await op.prepare!(ctx, args)
      if (this.closed || !checked.execute || !isDeepStrictEqual(checked.preview, data.preview)) {
        throw new Error('Datele s-au schimbat. Verifică o nouă previzualizare.')
      }
      let result = await checked.execute()
      if (result instanceof Invitation) {
        const { code, ...publicInfo } = result.link
        this.invitation = code
        result = publicInfo
      }
      if (op.name === 'join_staff') this.invite = undefined
      this.latest = { ...data, status: 'saved', message: 'Operațiune confirmată.', result }
    } catch (e) {
      this.latest = { action: op.name, local: this.local, proposal, status: 'error',
        message: message(e) + ' Recitește starea înainte de o nouă încercare.' }
    }
    return { data: this.latest }
  }
}
