export type SpvSource = {
  buyerCif: string
  environment: 'test' | 'prod'
  messageId: string
  proof: string
}

export type Connection = {
  configured: boolean
  environment: 'test' | 'prod'
  cif?: string
  assignedCif?: string | null
  venueName: string
}

export type Message = {
  id: string
  created: string
  details: string
  supplierCif?: string
  receipt?: { location_name: string, invoice_number: string }
}

export type InboxProps = {
  connection?: Connection
  messages?: Message[]
  busy: boolean
  error: string
  notice: string
  onUpload: () => void
  onConnect: (cif: string) => void
  onDisconnect: () => void
  onRefresh: (days: number) => void
  onReview: (message: Message) => void
  onOpen?: (message: Message) => void
  onRetry: () => void
}
