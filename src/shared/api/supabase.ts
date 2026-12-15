import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !key?.startsWith('sb_publishable_')) {
  throw new Error('Configurează VITE_SUPABASE_URL și VITE_SUPABASE_PUBLISHABLE_KEY sau pornește npm run local.')
}

export const db = createClient<Database>(url, key)
