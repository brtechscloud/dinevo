import { readFileSync, readdirSync, writeFileSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const read = file => readFileSync(new URL(file, root), 'utf8').replaceAll('\r\n', '\n')
const states = ['Funcțional local', 'Parțial', 'Propus']
const folders = ['echipa', 'meniu', 'sala', 'comenzi', 'incasari', 'gestiune', 'management']
const ids = new Set()
const updates = new Map()

function parse(file, path) {
  const text = read(path)
  const [, id, title, description] =
    /^# ([A-Z]{3}-\d{2,}) · ([^|\n]+)\n\n([^|\n]+)\n/.exec(text) ?? []
  if (!id || !file.startsWith(id.toLowerCase() + '-') || ids.has(id)) {
    throw new Error(`${path} — verifică ID-ul unic, titlul, descrierea și numele fișierului.`)
  }
  ids.add(id)
  const words = description.trim().split(/\s+/).length
  if (words < 10 || words > 15) throw new Error(`${id} — descrierea are ${words} cuvinte. Sunt necesare 10–15.`)
  const status = /^\*\*Stare\*\* — (.+)$/m.exec(text)?.[1]
  if (!states.includes(status)) throw new Error(`${id} — stare necunoscută.`)
  for (const section of ['**Actor** — ', '## Scenariu', '## Criterii de acceptare']) {
    if (!text.includes(section)) throw new Error(`${id} — lipsește secțiunea ${section}.`)
  }
  return { id, title, description, status, file, path }
}

function update(file, rows) {
  const current = read(file)
  const section = /<!-- cases:start -->\n[\s\S]*?\n<!-- cases:end -->/
  if (!section.test(current)) throw new Error(`${file} — lipsesc marcajele indexului.`)
  const next = current.replace(section, () => ['<!-- cases:start -->', '', ...rows, '', '<!-- cases:end -->'].join('\n'))
  if (current !== next) updates.set(file, next)
}

function table(items, link) {
  return [
    '| ID | Funcționalitate | Descriere | Stare |',
    '| --- | --- | --- | --- |',
    ...items.map(item => `| ${item.id} | [${item.title}](${item[link]}) | ${item.description} | ${item.status} |`),
  ]
}

const groups = folders.map(folder => {
  const dir = `proof-of-usecase/${folder}/`
  const index = dir + 'README.md'
  const title = /^# (.+)$/m.exec(read(index))[1]
  const items = readdirSync(new URL(dir, root))
    .filter(name => name.endsWith('.md') && name !== 'README.md')
    .map(name => parse(name, dir + name))
    .sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))
  if (!items.length) throw new Error(`Nu am găsit fișe în ${dir}.`)
  update(index, table(items, 'file'))
  return { folder, title, items }
})

function totals(label, items) {
  const counts = states.map(state => items.filter(item => item.status === state).length)
  return `| ${label} | ${[...counts, items.length].join(' | ')} |`
}

update('technical-debt.md', [
  `**${ids.size} funcționalități în ${groups.length} domenii.**`, '',
  '| Domeniu | Funcțional local | Parțial | Propus | Total |',
  '| --- | ---: | ---: | ---: | ---: |',
  ...groups.map(g => totals(`[${g.title}](#${g.folder})`, g.items)),
  totals('**Total**', groups.flatMap(g => g.items)),
  ...groups.flatMap(g => [
    '', `<a id="${g.folder}"></a>`, '', '## ' + g.title, '', ...table(g.items, 'path'),
  ]),
])

if (process.argv.includes('--check') && updates.size) {
  throw new Error(`Rulează npm run cases:index pentru ${[...updates.keys()].join(', ')}.`)
}
for (const [file, text] of updates) writeFileSync(new URL(file, root), text)
console.log(`${ids.size} fișe verificate. Indexuri actualizate: ${updates.size}.`)
