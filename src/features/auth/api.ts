import { db, passwordLink } from '../../shared/api/supabase'

export type AccountSession = { id: string, email: string, initialName: string }

export function observeSession(onChange: (account: AccountSession | null) => void) {
  const { data } = db.auth.onAuthStateChange((_event, session) => {
    const user = session?.user
    const name = user?.user_metadata?.initial_venue_name
    onChange(user ? { id: user.id, email: user.email ?? '', initialName: typeof name === 'string' ? name.trim() : '' } : null)
  })
  return () => data.subscription.unsubscribe()
}

type Registration = { redirectTo: string, initialName?: string }

export class ConfirmationRequired extends Error {}

export async function requestPasswordReset(email: string, redirectTo: string) {
  const { error } = await db.auth.resetPasswordForEmail(email, {
    redirectTo: new URL(redirectTo, location.origin).href,
  })
  if (error?.status === 429) throw new Error('Prea multe cereri. Încearcă din nou mai târziu.')
  if (error && error.code !== 'user_not_found') throw new Error('Nu am putut trimite linkul. Încearcă din nou.')
}

export class RecoveryExpired extends Error {}

export async function resetPassword(password: string) {
  if (passwordLink !== 'recovery') throw new RecoveryExpired()
  const { error } = await db.auth.updateUser({ password })
  if (error?.code === 'same_password') throw new Error('Alege o parolă diferită de cea veche.')
  if (error?.code === 'weak_password') throw new Error('Alege o parolă mai puternică, de cel puțin 10 caractere.')
  if (error?.status === 429) throw new Error('Prea multe încercări. Încearcă din nou mai târziu.')
  if (error && (error.status === 401 || error.status === 403 || error.name === 'AuthSessionMissingError')) {
    throw new RecoveryExpired()
  }
  if (error) throw new Error('Nu am putut salva parola. Încearcă din nou.')
  await endRecovery()
}

export async function endRecovery() {
  // Closing this in-memory session is best effort. Never retry a successful password update.
  if (passwordLink === 'recovery') await signOut().catch(() => {})
}

export async function resendConfirmation(email: string, redirectTo: string) {
  const { error } = await db.auth.resend({
    type: 'signup', email,
    options: { emailRedirectTo: new URL(redirectTo, location.origin).href },
  })
  if (error?.status === 429) throw new Error('Așteaptă un minut înainte de a cere un nou link.')
  if (error) throw new Error('Nu am putut retrimite confirmarea. Verifică adresa și încearcă din nou.')
}

export async function authenticate(email: string, password: string, registration?: Registration) {
  const { data, error } = registration
    ? await db.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: new URL(registration.redirectTo, location.origin).href,
          data: registration.initialName ? { initial_venue_name: registration.initialName } : {},
        },
      })
    : await db.auth.signInWithPassword({ email, password })

  if (error) {
    if (error.code === 'invalid_credentials') throw new Error('Adresa de e-mail sau parola este incorectă.')
    if (error.code === 'user_already_exists') throw new Error('Există deja un cont cu această adresă. Intră în cont.')
    if (error.code === 'email_not_confirmed') throw new ConfirmationRequired('Confirmă adresa de e-mail înainte de autentificare.')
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
