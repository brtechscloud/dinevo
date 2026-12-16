import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !key?.startsWith('sb_publishable_')) {
  throw new Error('Configurează VITE_SUPABASE_URL și VITE_SUPABASE_PUBLISHABLE_KEY sau pornește npm run local.')
}

// Auth consumes the fragment during initialization, before lazy screens mount.
function recoveryLink() {
  const hash = new URLSearchParams(location.hash.slice(1))
  const query = new URLSearchParams(location.search)
  // Expired signup and recovery links can arrive without a type.
  if (hash.get('error_code') === 'otp_expired' || query.get('error_code') === 'otp_expired') return 'expired'
  return hash.get('type') === 'recovery' ? 'recovery' : null
}

export const passwordLink = recoveryLink()

// Keep recovery credentials in this tab only. A failed link must never fall
// back to an existing account or replace another tab's session.
export const db = createClient<Database>(url, key, passwordLink ? {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: passwordLink === 'recovery' },
} : {})
