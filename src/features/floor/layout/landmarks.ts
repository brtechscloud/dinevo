import type { Landmark, XY } from './types'

export const landmarkNames = {
  beach: 'Plajă', water: 'Apă', pool: 'Piscină', terrace: 'Terasă', street: 'Stradă', garden: 'Grădină',
} satisfies Record<Landmark['kind'], string>

export const landmarkKinds = Object.keys(landmarkNames) as Landmark['kind'][]
export const landmarkLimit = 64
export const landmarkSize = { min: 40, max: 100000 }

export function validLandmarks(value: Landmark[] | undefined) {
  return value === undefined || (Array.isArray(value) && value.length <= landmarkLimit && value.every(mark =>
    mark && landmarkKinds.includes(mark.kind) && Object.keys(mark).length === 5 &&
    [mark.x, mark.y].every(n => Number.isSafeInteger(n) && Math.abs(n) <= 100000) &&
    [mark.width, mark.height].every(n => Number.isSafeInteger(n) && n >= landmarkSize.min && n <= landmarkSize.max)))
}

type Frame = XY & { width: number, height: number }
export const sides = {
  bottom: 'Jos', right: 'Dreapta', top: 'Sus', left: 'Stânga', center: 'În centru',
}
export type Side = keyof typeof sides

const limit = (cm: number) => Math.round(Math.max(-100000, Math.min(100000, cm)))

export function positionLandmark(mark: Landmark, { x, y }: XY): Landmark {
  return { ...mark, x: limit(x), y: limit(y) }
}

export function alignLandmark(mark: Landmark, frame: Frame, side: Side): Landmark {
  const { x, y, width, height } = frame
  const horizontal = side === 'top' || side === 'bottom'
  const rotate = side !== 'center' && horizontal !== (mark.width >= mark.height)
  const w = rotate ? mark.height : mark.width
  const h = rotate ? mark.width : mark.height
  const dx = side === 'left' ? -1 : side === 'right' ? 1 : 0
  const dy = side === 'top' ? -1 : side === 'bottom' ? 1 : 0
  return {
    ...mark, width: w, height: h,
    x: limit(x + width / 2 + dx * ((width + w) / 2 + 20)),
    y: limit(y + height / 2 + dy * ((height + h) / 2 + 20)),
  }
}

export function makeLandmark(kind: Landmark['kind'], frame: Frame, existing: Landmark[], position?: XY) {
  const strip = kind === 'street' || kind === 'water' || kind === 'beach'
  const width = Math.min(landmarkSize.max, Math.max(100, Math.round(frame.width * (strip ? 1 : .45))))
  const height = Math.min(landmarkSize.max, Math.max(80, Math.round(frame.height * (strip ? .22 : .36))))
  const mark = { kind, width, height, x: 0, y: 0 }
  if (position) return positionLandmark(mark, position)
  for (const side of ['bottom', 'right', 'top', 'left'] as const) {
    const alongSide = strip && (side === 'left' || side === 'right')
    const candidate = alignLandmark(alongSide ? { ...mark, width: Math.max(100, Math.min(frame.height, 100000)) } : mark, frame, side)
    if (!existing.some(other => 2 * Math.abs(other.x - candidate.x) < other.width + candidate.width
      && 2 * Math.abs(other.y - candidate.y) < other.height + candidate.height)) return candidate
  }
  // Keep the new shape visible even after all four sides have been used.
  const bottom = Math.max(frame.y + frame.height, ...existing.map(m => m.y + m.height / 2))
  return alignLandmark(mark, { ...frame, height: bottom - frame.y }, 'bottom')
}
