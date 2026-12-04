import { createHash } from 'node:crypto'

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical)
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([key]) => !['review', 'id', 'createdAt', 'updatedAt', 'globalType', '_status'].includes(key))
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, item]) => [key, canonical(item)]),
    )
  }
  return value ?? null
}

export function contentFingerprint(version: Record<string, unknown>): string {
  return createHash('sha256').update(JSON.stringify(canonical(version))).digest('hex')
}
