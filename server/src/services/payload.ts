import { getPayload, type Payload } from 'payload'
import config from '../payload.config.ts'

let client: Promise<Payload> | undefined

export function getCms(): Promise<Payload> {
  client ||= getPayload({ config })
  return client
}
