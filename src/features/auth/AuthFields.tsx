import { useState, type ReactNode } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Brand } from '../../shared/ui/Brand'
import { IconButton } from '../../shared/ui/IconButton'
import serviceArt from '../../../brand/assets/servire.svg'
import kitchenArt from '../../../brand/assets/bucatarie.svg'

export function AuthLayout({ owner, children }: { owner: boolean, children: ReactNode }) {
  return <main className="account dv">
    <div className="auth-layout">
      <div className="auth-image" aria-hidden="true">
        <p>Tot restaurantul,<br />cap la cap.</p>
        <img src={owner ? kitchenArt : serviceArt} alt="" />
      </div>
      <div className="auth-form">
        <Brand />
        {children}
      </div>
    </div>
  </main>
}

type EmailProps = {
  email: string
  change: (value: string) => void
  autoFocus?: boolean
  disabled: boolean
}

export function EmailField({ email, change, ...props }: EmailProps) {
  return <label>E-mail
    <input name="email" type="email" autoComplete="email" required maxLength={254}
      placeholder="nume@exemplu.ro" value={email} onChange={event => change(event.target.value)} {...props} />
  </label>
}

type PasswordProps = {
  mode: 'login' | 'signup' | 'reset' | 'confirm'
  forgot?: () => void
  disabled?: boolean
}

export function PasswordField({ mode, forgot, disabled }: PasswordProps) {
  const [visible, setVisible] = useState(false)
  const id = mode === 'confirm' ? 'confirm' : 'password'
  const label = mode === 'reset' ? 'Parolă nouă' : mode === 'confirm' ? 'Confirmă parola' : 'Parolă'
  const placeholder = mode === 'login' ? 'Parola contului'
    : mode === 'confirm' ? 'Repetă parola nouă' : 'Cel puțin 10 caractere'
  const toggle = (visible ? 'Ascunde' : 'Arată') + (mode === 'confirm' ? ' confirmarea parolei' : ' parola')
  return <div className="password-field">
    <label htmlFor={id}>{label}</label>
    <span className="password">
      <input id={id} name={id} type={visible ? 'text' : 'password'} required disabled={disabled}
        minLength={mode === 'login' ? 1 : 10} autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
        placeholder={placeholder} />
      <IconButton label={toggle} disabled={disabled} onClick={() => setVisible(!visible)}>
        {visible ? <EyeOff/> : <Eye/>}
      </IconButton>
    </span>
    {forgot && <button type="button" className="text-button" disabled={disabled} onClick={forgot}>
      Am uitat parola
    </button>}
  </div>
}
