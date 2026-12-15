import { db } from '../../shared/api/supabase'

export type Owner = { id: string, initialName: string }

export function observeOwner(onChange: (owner: Owner | null) => void) {
  const { data } = db.auth.onAuthStateChange((_event, session) => {
    const user = session?.user
    const name = user?.user_metadata?.initial_venue_name
    onChange(user ? { id: user.id, initialName: typeof name === 'string' ? name.trim() : '' } : null)
  })
  return () => data.subscription.unsubscribe()
}

export async function authenticate(email: string, password: string, name?: string) {
  const { data, error } = name
    ? await db.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: new URL('/admin', location.origin).href,
          data: { initial_venue_name: name },
        },
      })
    : await db.auth.signInWithPassword({ email, password })

  if (error) {
    if (error.code === 'invalid_credentials') throw new Error('Adresa de e-mail sau parola este incorectă.')
    if (error.code === 'user_already_exists') throw new Error('Există deja un cont cu această adresă. Intră în cont.')
    if (error.code === 'email_not_confirmed') throw new Error('Confirmă adresa de e-mail înainte de autentificare.')
    if (error.code === 'weak_password') throw new Error('Alege o parolă mai puternică, de cel puțin 10 caractere.')
    if (error.status === 429) throw new Error('Prea multe încercări. Așteaptă puțin și încearcă din nou.')
    throw new Error('Nu am putut verifica datele contului. Încearcă din nou.')
  }
  return data.session ? 'signed-in' : 'confirm-email'
}

export async function signOut() {
  const { error } = await db.auth.signOut({ scope: 'local' })
  if (error) throw new Error('Deconectarea a eșuat. Încearcă din nou.')
}

export async function getMenuSlug(signal: AbortSignal): Promise<string | null> {
  const { data, error } = await db.rpc('my_menu_slug').abortSignal(signal)
  if (error) throw new Error('Nu am putut încărca meniul contului.')
  return data
}

export async function createMenu(name: string, signal?: AbortSignal): Promise<string> {
  const request = db.rpc('create_menu', { venue_name: name })
  const { data, error } = await (signal ? request.abortSignal(signal) : request)
  if (error || !data) throw new Error('Nu am putut crea meniul. Verifică numele localului și încearcă din nou.')
  return data
}
