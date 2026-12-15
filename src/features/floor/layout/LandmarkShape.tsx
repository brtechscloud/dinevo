import { useId } from 'react'
import type { Landmark } from './types'
import { landmarkNames } from './landmarks'
import './landmark-shape.css'

// Each symbol shares a 24 × 24 view box with its button in the editor.
export function LandmarkIcon({ kind }: Pick<Landmark, 'kind'>) {
  switch (kind) {
    case 'beach': return <>
      <path d="M3 9a9.5 9.5 0 0 1 18 5L3 9Z" fill="var(--dv-apricot)" />
      <path d="M9 10.5q2-6 6-7.5 2 4 0 9M12 11.5 9.5 20M3 21q7-3 15 0" />
    </>
    case 'water': return <>
      <circle cx="15" cy="7" r="4" fill="var(--dv-lime)" />
      <path d="M2 14q2.5-3 5 0t5 0 5 0 5 0M2 19q2.5-3 5 0t5 0 5 0 5 0" />
    </>
    case 'pool': return <path d="M4 6a2.5 2.5 0 0 1 5 0v9m3-9a2.5 2.5 0 0 1 5 0v9M9 8h8m-8 4h8M2 18q2.5-3 5 0t5 0 5 0 5 0" />
    case 'terrace': return <>
      <path d="M3 4h18l1 5a2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0 2.5 2.5 0 0 1-5 0Z" fill="var(--dv-lime)" />
      <path d="M4 12v8m16-8v8M8 16h8m-4 0v4" />
    </>
    case 'street': return <path d="M8 3 3 21M16 3l5 18M12 4v2m0 4v3m0 4v4" />
    case 'garden': return <>
      <path d="M12 19Q2 21 2 8q10 0 10 11Zm0-3Q9 4 22 3q0 12-10 13Z" fill="var(--dv-lime)" />
      <path d="m7 13 5 6v3m0-4 5-9" />
    </>
  }
}

function Texture({ kind }: Pick<Landmark, 'kind'>) {
  switch (kind) {
    case 'beach': return <path d="M6 4h1m17 6h1M13 18h1m-13-5h1" strokeWidth="2.5" />
    case 'water': return <path d="M-1 6q4-5 8 0t8 0 8 0 8 0 8 0M7 17q4-5 8 0t8 0" />
    case 'pool': return <path d="M0 5H32M0 17H32M8 5v12M24-7V5m0 12v12" />
    case 'terrace': return <path d="M0 0v24m8 0V0m8 0v24m8 0V0m8 0v24M0 6h8m8 12h8" />
    case 'garden': return <path d="M2 4q8-1 7 6-7 1-7-6Zm17 15q0-7 7-6 0 7-7 6Z" />
    case 'street': return null
  }
}

export function LandmarkShape({ landmark, scale }: { landmark: Landmark, scale: number }) {
  const pattern = useId()
  const { kind, x, y } = landmark
  const vertical = landmark.height > landmark.width * 1.4
  const w = (vertical ? landmark.height : landmark.width) * scale
  const h = (vertical ? landmark.width : landmark.height) * scale
  const street = kind === 'street'
  const radius = street ? 0 : Math.min(kind === 'pool' ? 18 : 8, w / 6, h / 4)
  const rect = { x: -w / 2, y: -h / 2, width: w, height: h, rx: radius }
  const size = Math.min(24, h * .75, w * .78)
  const label = landmarkNames[kind]
  const font = Math.min(14, h * .47, (w - size - 16) / (label.length * .65))
  const labelWidth = font >= 10 ? font * label.length * .65 + 5 : 0
  const width = Math.min(w, size + labelWidth + 10)
  const height = Math.min(h, size + 5)
  return <g className="landmark-shape" data-kind={kind}
    transform={`translate(${x} ${y}) scale(${1 / scale}) rotate(${vertical ? -90 : 0})`}>
    <title>{label}</title>
    <rect {...rect} fill="var(--landmark-fill)" />
    {street ? <g stroke="var(--dv-white)" fill="none">
      <path d={`M${-w / 2} 0h${w}`} strokeWidth={2} strokeDasharray="11 7" />
      {h >= 12 && <path d={`M${-w / 2} ${3 - h / 2}h${w}M${-w / 2} ${h / 2 - 3}h${w}`} />}
    </g> : <>
      <defs>
        <pattern id={pattern} patternUnits="userSpaceOnUse" width="32" height="24">
          <g fill="none" stroke="currentColor" strokeLinecap="round"><Texture kind={kind} /></g>
        </pattern>
      </defs>
      <rect {...rect} fill={`url(#${pattern})`} opacity={kind === 'beach' ? .35 : .18} />
      <rect {...rect} stroke="currentColor" strokeOpacity=".6" strokeWidth={kind === 'pool' ? 2 : 1} fill="none" />
    </>}
    {size >= 9 && <g>
      <rect x={-width / 2} y={-height / 2} width={width} height={height} rx={height / 4}
        fill={street ? 'var(--dv-white)' : 'var(--landmark-fill)'} />
      <g transform={`translate(${-(size + labelWidth) / 2} ${-size / 2}) scale(${size / 24})`} className="landmark-icon">
        <LandmarkIcon kind={kind} />
      </g>
      {labelWidth > 0 && <text x={(size + 5) / 2} fontSize={font}>{label}</text>}
    </g>}
  </g>
}
