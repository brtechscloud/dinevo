import type { z } from 'zod'
import type { Board, Venue } from '../../src/shared/workspace'

export type Context = {
  slug: string
  venue?: Venue
  board: () => Promise<Board>
  requestId: string
  signal: AbortSignal
  origin: string
  file: (name: string) => Promise<File>
  secret: (name: 'pin' | 'invite') => string
  memory: Map<string, string> // per session and location
}

export type Proposal = {
  preview: unknown
  execute?: () => Promise<unknown>
  ingredients?: { id: string, name: string, unit: string }[]
}

type Definition<T> = {
  name: string
  description: string
  access: 'admin' | 'team' | 'public' | 'account'
  section: string // e.g. '#sala', '/admin', '/admin/:slug', '/m/:slug'
  input: z.ZodType<T>
}

export type Operation = Definition<unknown> & {
  read?: (ctx: Context, args: unknown) => Promise<unknown>
  prepare?: (ctx: Context, args: unknown) => Promise<Proposal>
}

export function read<T>(spec: Definition<T> & { read(ctx: Context, args: T): Promise<unknown> }): Operation {
  return { ...spec, read: (ctx, args) => spec.read(ctx, spec.input.parse(args)) }
}

export function write<T>(spec: Definition<T> & { prepare(ctx: Context, args: T): Promise<Proposal> }): Operation {
  return { ...spec, prepare: (ctx, args) => spec.prepare(ctx, spec.input.parse(args)) }
}
