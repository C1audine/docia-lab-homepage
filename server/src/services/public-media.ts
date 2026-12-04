import path from 'node:path'
import type { StoredSnapshot } from './snapshot.ts'
import { PublicRequestError } from './public-http.ts'

export function authorizedMedia(snapshot: StoredSnapshot, id: string): { filename: string; mimeType: string } {
  const media = snapshot.media[id]
  if (!media) throw new PublicRequestError(404, 'NOT_FOUND', 'Media not found')
  if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(media.mimeType)) {
    throw new PublicRequestError(404, 'NOT_FOUND', 'Media not found')
  }
  return media
}

export function mediaFilePath(root: string, filename: string): string {
  if (!filename || filename !== path.basename(filename) || filename.startsWith('.')) {
    throw new PublicRequestError(404, 'NOT_FOUND', 'Media not found')
  }
  const resolvedRoot = path.resolve(root)
  const file = path.resolve(resolvedRoot, filename)
  if (path.dirname(file) !== resolvedRoot) throw new PublicRequestError(404, 'NOT_FOUND', 'Media not found')
  return file
}
