import { PRODUCT_NAME } from '../product'
import wordmark from '../../../brand/assets/dinevo.svg'

export function Brand({ name, miez }: { name?: string, miez?: boolean }) {
  if (!name) return <img className="platform-brand" src={wordmark} alt={PRODUCT_NAME} width="172" height="30" />
  return <div className="brand">{miez && <img src="/mark.svg" alt="" width="42" height="42" />}{name}</div>
}
