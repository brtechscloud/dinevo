import { z } from 'zod'
import { createMenu, getMenuSlug } from '../../src/features/auth/api'
import { save } from '../../src/features/locations/api'
import * as team from '../../src/features/team/api'
import { read, write } from './operation'

const directory = { access: 'admin', section: '/admin' } as const
const roster = { access: 'admin', section: '#echipa' } as const
const name = z.string().trim().min(1).max(80)
const home = z.enum(['sala','rezervari','cereri','comenzi','bucatarie','note','echipa'])
const address = z.string().trim().max(180)

export class Invitation {
  constructor(readonly link: team.NewLink) {}
}

export const operations = [
  write({
    name: 'create_menu', access: 'account', section: '/admin',
    description: 'Înființează prima locație în contul autentificat, cu o copie a meniului Miez.',
    input: z.strictObject({ name }),
    async prepare({ signal }, { name }) {
      if (await getMenuSlug(signal)) throw new Error('Ai deja o organizație. Folosește add_location.')
      return { preview: { prima_locație: name }, execute: async () => ({ slug: await createMenu(name, signal) }) }
    },
  }),
  write({
    ...directory, name: 'rename_organization',
    description: 'Redenumește organizația din care face parte locația, pentru toate locațiile ei.',
    input: z.strictObject({ name, organization_revision: z.uuid() }),
    async prepare({ venue, requestId }, { name, organization_revision }) {
      if (!venue || venue.organization_revision !== organization_revision) throw new Error('Recitește organizația în dinevo_session.')
      const form = new FormData()
      form.set('name', name)
      return { preview: { before: venue.organization, after: name, organization_revision },
        execute: () => save({ type: 'organization', venue }, form, requestId) }
    },
  }),
  ...(['add_location', 'edit_location'] as const).map(action => write({
    ...directory, name: action,
    description: action === 'add_location'
      ? 'Adaugă o locație goală în organizația locației selectate. Alege nume, adresă și ecran inițial.'
      : 'Editează numele, adresa sau ecranul inițial al locației. Folosește revision din dinevo_session.',
    input: z.strictObject({ name: name.optional(), address: address.optional(), home: home.optional(), revision: z.uuid().optional() }),
    async prepare({ venue, requestId }, input) {
      const current = action === 'edit_location' ? venue : undefined
      if (current?.revision !== input.revision) throw new Error('Verifică versiunea locației în dinevo_session. La creare omite revision.')
      const after = { name: input.name ?? current?.name, address: input.address ?? current?.address ?? '',
        home: input.home ?? current?.home ?? 'sala' }
      if (!after.name) throw new Error('Precizează numele locației.')
      const form = new FormData()
      for (const [k,v] of Object.entries(after)) form.set(k, v!)
      return { preview: { before: current, after }, execute: () => save({ type: 'location', venue: current }, form, requestId) }
    },
  })),
  read({
    name: 'service_board', access: 'team', section: '#cereri',
    description: 'Cererile de servire, echipa, turele și volumul de lucru. Folosește occupancy pentru detalii despre locuri.',
    input: z.strictObject({}),
    async read(ctx) {
      const { role, staff, requests, tickets, pending_orders, pending_reservations } = await ctx.board()
      return { role, staff, requests, tickets, pending_orders, pending_reservations }
    },
  }),
  write({
    name: 'set_shift', access: 'team', section: '#echipa',
    description: 'Începe sau încheie tura proprie. Administratorul alege angajatul din service_board.',
    input: z.strictObject({ member_id: z.uuid().optional(), working: z.boolean() }),
    async prepare(ctx, { member_id, working }) {
      const board = await ctx.board()
      const member = board.staff.find(m => member_id ? m.id === member_id : m.mine)
      if (!member || (!member.mine && board.role !== 'admin')) throw new Error('Verifică membrul echipei și drepturile asupra turei.')
      if (Boolean(member.shift_since) === working) return { preview: { member, status: 'Tura este deja în starea cerută.' } }
      return { preview: { member, working }, execute: () => team.setShift(member.id, working) }
    },
  }),
  write({
    ...roster, name: 'remove_staff', description: 'Retrage accesul unui angajat. Cererile active ale acestuia revin în coadă.',
    input: z.strictObject({ member_id: z.uuid() }),
    async prepare(ctx, { member_id }) {
      const member = (await ctx.board()).staff.find(m => m.id === member_id)
      if (!member) throw new Error('Verifică echipa locației.')
      return { preview: { retragere_acces: member }, execute: () => team.removeStaff(member_id) }
    },
  }),
  read({
    ...roster, name: 'staff_invites', description: 'Listează invitațiile active fără coduri de acces.',
    input: z.strictObject({}), read: ctx => team.activeInvites(ctx.slug, ctx.signal),
  }),
  write({
    ...roster, name: 'create_staff_link',
    description: 'Generează o invitație unică de ospătar. Codul rămâne pe pagina locală de confirmare. Nu trimite mesaje.',
    input: z.strictObject({}),
    async prepare({ slug }) {
      return { preview: { rol: 'Ospătar', valabilitate: '15 minute' },
        execute: async () => new Invitation(await team.createInvite(slug)) }
    },
  }),
  write({
    ...roster, name: 'revoke_staff_invite', description: 'Revocă o invitație activă.',
    input: z.strictObject({ invite_id: z.uuid() }),
    async prepare({ slug, signal }, { invite_id }) {
      const link = (await team.activeInvites(slug, signal)).links.find(link => link.id === invite_id)
      if (!link) throw new Error('Invitația nu este activă în această locație.')
      return { preview: { revocare: link }, execute: () => team.revokeInvite(slug, invite_id) }
    },
  }),
  write({
    name: 'join_staff', access: 'account', section: '/servire',
    description: 'Verifică invitația introdusă pe pagina locală și pregătește înscrierea ca ospătar. Nu cere codul în chat.',
    input: z.strictObject({ staff_name: z.string().trim().min(1).max(60) }),
    async prepare(ctx, { staff_name }) {
      const code = ctx.secret('invite')
      const invitation = await team.previewInvite(code, ctx.signal)
      if (!invitation) throw new Error('Invitația nu mai este valabilă.')
      return { preview: { invitation, staff_name, rol: 'Ospătar' },
        execute: async () => ({ slug: await team.joinStaff(code, staff_name) }) }
    },
  }),
]
