import { db } from '../../shared/api/supabase'
import type { Overview } from './model'

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const text = (value: unknown): value is string => typeof value === 'string'
const amount = (value: unknown) => value === null || (text(value) && /^-?\d+$/.test(value))
const decimal = (value: unknown) => text(value) && /^-?\d+(\.\d{1,3})?$/.test(value)
const unit = (value: unknown) => value === 'kg' || value === 'l' || value === 'buc'
const list = (value: unknown, check: (item: Record<string, unknown>) => boolean) =>
  Array.isArray(value) && value.every((item) => object(item) && check(item))

function validOverview(value: unknown): value is Overview {
  if (
    !object(value) ||
    !text(value.starts_at) ||
    !list(value.companies, (c) => text(c.id) && text(c.name))
  )
    return false
  return list(value.locations, (location) => {
    const m = location.metrics
    if (
      !text(location.id) ||
      !text(location.slug) ||
      !text(location.name) ||
      !(location.company_id === null || text(location.company_id)) ||
      !(location.company_name === null || text(location.company_name)) ||
      !object(m) ||
      !object(m.access)
    )
      return false
    const a = m.access
    const expiry = m.expiry
    if (
      typeof a.stock !== 'boolean' ||
      typeof a.costs !== 'boolean' ||
      typeof a.finance !== 'boolean' ||
      typeof m.visits !== 'number' ||
      typeof m.portions !== 'number' ||
      (a.stock
        ? !object(expiry) || typeof expiry.expired_lots !== 'number' || typeof expiry.expiring_lots !== 'number'
        : expiry !== null) ||
      !(m.missing_cost_portions === null || typeof m.missing_cost_portions === 'number') ||
      !amount(m.revenue_bani) ||
      !amount(m.known_cost_bani) ||
      !amount(m.known_margin_bani) ||
      !amount(m.stock_value_bani) ||
      !amount(m.consumption_value_bani) ||
      !amount(m.loss_value_bani)
    )
      return false
    const ingredient = (i: Record<string, unknown>) =>
      text(i.id) && text(i.name) && unit(i.unit) && decimal(i.stock)
    const consumption = (i: Record<string, unknown>) =>
      text(i.ingredient_id) &&
      text(i.name) &&
      unit(i.unit) &&
      decimal(i.quantity) &&
      amount(i.value_bani)
    const stock = (i: Record<string, unknown>) =>
      consumption(i) &&
      text(i.store_id) &&
      text(i.store) &&
      text(i.grouping_name) &&
      decimal(i.expired_quantity) &&
      decimal(i.expiring_quantity) &&
      ['kitchen', 'bar', 'central', 'transit'].includes(String(i.kind))
    const loss = (i: Record<string, unknown>) =>
      text(i.id) &&
      text(i.name) &&
      unit(i.unit) &&
      decimal(i.quantity) &&
      text(i.reason) &&
      text(i.recorded_at) &&
      amount(i.value_bani)
    return a.stock
      ? list(m.ingredients, ingredient) &&
          list(m.stock_rows, stock) &&
          list(m.consumption, consumption) &&
          list(m.losses, loss)
      : m.ingredients === null &&
          m.stock_rows === null &&
          m.consumption === null &&
          m.losses === null
  })
}

export async function readOperations(
  slug: string,
  company: string,
  days: number,
  signal: AbortSignal,
) {
  const { data, error } = await db
    .rpc('operations_overview', {
      venue_slug: slug,
      ...(company ? { company_id: company } : {}),
      span_days: days,
    })
    .abortSignal(signal)
  if (error || !validOverview(data))
    throw new Error('Raportul nu a putut fi actualizat. Verifică accesul și conexiunea.')
  return data
}
