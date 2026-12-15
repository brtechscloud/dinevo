import { db } from '../../shared/api/supabase'
import type { Json } from '../../shared/api/database.types'
import { states, type Delivery } from './model'

type Receipt = { visit_id: string, items: { quantity: number, unit_bani: number }[] }
type RoomCharge = { payment_id: string, room: string, amount_bani: number, tip_bani: number }
type Dispatch = {
  order_id: string
  created_at: string
  source: string
  reference: string
  point: string
  status: keyof typeof states
  total_bani: number
}
export type IntegrationDay = { pos: Receipt[], pms: RoomCharge[], deliveries: Dispatch[] }

function isRecord(value: Json | undefined): value is { [key: string]: Json | undefined } {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isDay(day: Json): day is IntegrationDay {
  return isRecord(day) && Array.isArray(day.pos) && day.pos.every(receipt =>
    isRecord(receipt) && typeof receipt.visit_id === 'string' && Array.isArray(receipt.items)
      && receipt.items.every(i => isRecord(i) && typeof i.quantity === 'number' && typeof i.unit_bani === 'number'))
    && Array.isArray(day.pms) && day.pms.every(charge =>
      isRecord(charge) && typeof charge.payment_id === 'string' && typeof charge.room === 'string'
        && typeof charge.amount_bani === 'number' && typeof charge.tip_bani === 'number')
    && Array.isArray(day.deliveries) && day.deliveries.every(order =>
      isRecord(order) && typeof order.order_id === 'string' && typeof order.point === 'string'
        && typeof order.created_at === 'string' && Number.isFinite(Date.parse(order.created_at))
        && typeof order.source === 'string' && typeof order.reference === 'string'
        && typeof order.status === 'string' && Object.hasOwn(states, order.status)
        && typeof order.total_bani === 'number')
}

export async function readDay(slug: string, day: string, signal: AbortSignal): Promise<IntegrationDay> {
  const { data, error } = await db.rpc('integration_day', { venue_slug: slug, business_day: day }).abortSignal(signal)
  if (error || !isDay(data)) throw new Error('Nu am putut citi datele zilei.')
  return data
}

export async function sendDelivery(slug: string, pointId: string, delivery: Delivery) {
  const { data, error } = await db.rpc('import_delivery', { venue_slug: slug, point_id: pointId, delivery })
  if (error?.code === '23505') throw new Error('Comanda a fost deja importată. Verifică numărul la partener.')
  if (error?.code === '40001') throw new Error('S-a schimbat punctul sau oferta. Verifică locul și prețurile.')
  if (error?.code === 'PT409') {
    if (error.message === 'Stoc insuficient.' || error.message === 'Produs indisponibil.') {
      throw new Error(error.message + ' Verifică produsele și cantitățile din livrare.')
    }
    throw new Error('Punctul are o rezervare activă. Alege alt loc pentru livrare.')
  }
  if (error?.code === '22023') throw new Error('Verifică partenerul, numărul comenzii și cantitățile.')
  if (error || !data) throw new Error('Trimiterea nu a fost confirmată. Verifică lista de livrări.')
}
