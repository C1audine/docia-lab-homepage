import { lstat, readFile } from 'node:fs/promises'
import { getCms } from '../../../../../../services/payload.ts'
import { authorizedMedia, mediaFilePath } from '../../../../../../services/public-media.ts'
import { assertNoPublicQuery, NO_CACHE, publicError, PublicRequestError } from '../../../../../../services/public-http.ts'
import { readPublicSnapshot } from '../../../../../../services/snapshot.ts'

export const dynamic = 'force-dynamic'

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    assertNoPublicQuery(request)
    const { id } = await params
    const snapshot = await readPublicSnapshot(await getCms())
    const media = authorizedMedia(snapshot, id)
    const file = mediaFilePath(process.env.MEDIA_DIR || './media', media.filename)
    const stat = await lstat(file).catch(() => {
      throw new PublicRequestError(404, 'NOT_FOUND', 'Media not found')
    })
    if (!stat.isFile()) throw new PublicRequestError(404, 'NOT_FOUND', 'Media not found')
    const bytes = await readFile(file)
    return new Response(new Uint8Array(bytes), {
      headers: {
        'Cache-Control': NO_CACHE,
        'Content-Type': media.mimeType,
        'Content-Length': String(bytes.byteLength),
        'Content-Disposition': media.mimeType === 'application/pdf' ? 'attachment' : 'inline',
        'Content-Security-Policy': 'sandbox',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    return publicError(error)
  }
}
