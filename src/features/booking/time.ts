const timeZone = 'Europe/Bucharest'
const local = new Intl.DateTimeFormat('sv-SE', {
  timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
})

export const bookingDate = new Intl.DateTimeFormat('ro-RO', {
  timeZone, dateStyle: 'medium', timeStyle: 'short',
})

export function localTime(value: string) {
  return local.format(new Date(value)).replace(' ', 'T')
}

export function localNow() {
  return localTime(new Date().toISOString())
}

// Use UTC arithmetic on wall-clock fields to avoid the browser's own time zone.
export function shiftMinutes(value: string, length: number) {
  const date = new Date(value + 'Z')
  if (!Number.isFinite(date.getTime())) return ''
  date.setUTCMinutes(date.getUTCMinutes() + length)
  return date.toISOString().slice(0, 16)
}

export function defaultEnd(start: string, kind: 'table' | 'room' | 'bar') {
  if (!start) return ''
  if (kind !== 'room') return shiftMinutes(start, 120)
  return shiftMinutes(start, 1440).slice(0, 10) + 'T11:00'
}

export function defaultStart(now: string, room: boolean) {
  if (!room) return shiftMinutes(now, 60 - Number(now.slice(-2)))
  const today = now.slice(0, 10) + 'T15:00'
  return today < now ? shiftMinutes(today, 1440) : today
}
