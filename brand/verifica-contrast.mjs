import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8')
  .replace(/\/\*[\s\S]*?\*\//g, '')
const colors = new Map()
for (const [, name, value] of css.matchAll(/--dv-([\w-]+)\s*:\s*([^;}]+)/g)) {
  colors.set(name, value.trim())
}

// Luminanță relativă sRGB conform WCAG 2.2, pentru culori opace.
function luminance(name) {
  const hex = colors.get(name)
  if (!/^#[\da-f]{6}$/i.test(hex)) {
    throw new Error(`Valoare lipsă sau invalidă pentru --dv-${name}. Folosește #RRGGBB.`)
  }
  const [r, g, b] = hex.slice(1).match(/../g).map(channel => {
    const s = parseInt(channel, 16) / 255
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const text = [
  'ink/paper', 'ink/white', 'ink/lime', 'ink/apricot', 'muted/paper', 'muted/white',
  'white/blue', 'white/blue-hover', 'paper/blue', 'lime/blue', 'blue/paper', 'blue/lime',
  'danger/white', 'danger/paper', 'success/paper', 'success/white', 'white/ink',
]
const controls = ['border/white', 'border/paper']
const format = value => value.toFixed(2).replace('.', ',') + ':1'

console.log('Prim-plan/fundal     Raport    Prag     Rezultat')
for (const [pairs, threshold] of [[text, 4.5], [controls, 3]]) {
  for (const pair of pairs) {
    const [a, b] = pair.split('/').map(luminance)
    const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
    const passes = ratio >= threshold
    console.log(pair.padEnd(20), format(ratio).padEnd(9), format(threshold), passes ? '  OK' : '  Sub prag')
    if (!passes) process.exitCode = 1
  }
}
