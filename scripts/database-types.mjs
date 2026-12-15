import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { format } from 'prettier'

const file = new URL('../src/shared/api/database.types.ts', import.meta.url)
const source = execFileSync(process.execPath, [
  'node_modules/supabase/dist/supabase.js', 'gen', 'types', '--schema', 'public',
], { cwd: new URL('../', import.meta.url), encoding: 'utf8' })
if (!source.includes('export type Database')) throw new Error('Lipsește schema Supabase locală.')

const contract = '// Actualizează din schema locală cu npm run db:types.\n' +
  await format(source, { parser: 'typescript', singleQuote: true, semi: false, printWidth: 100 })

if (process.argv.includes('--check')) {
  if (readFileSync(file, 'utf8').replaceAll('\r\n', '\n') !== contract) {
    throw new Error('Contractul diferă de schema locală. Verifică migrările și rulează npm run db:types.')
  }
} else {
  writeFileSync(file, contract)
}
