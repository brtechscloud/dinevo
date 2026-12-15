import type { ComponentProps } from 'react'

type Props = Omit<ComponentProps<'button'>, 'aria-label'> & { label: string }

export function IconButton({ label, className = '', ...props }: Props) {
  return <button type="button" className={`icon ${className}`} aria-label={label} title={label} {...props} />
}
