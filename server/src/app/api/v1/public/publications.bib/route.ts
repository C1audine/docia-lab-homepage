import { getCms } from '../../../../../services/payload.ts'
import { assertNoPublicQuery, isNotModified, NO_CACHE, publicEtag, publicError } from '../../../../../services/public-http.ts'
import { readPublicSnapshot } from '../../../../../services/snapshot.ts'

export const dynamic = 'force-dynamic'

export async function GET(request: Request): Promise<Response> {
  try {
    assertNoPublicQuery(request)
    const snapshot = await readPublicSnapshot(await getCms())
    const etag = publicEtag(snapshot.revision)
    const headers = {
      'Cache-Control': NO_CACHE,
      'Content-Type': 'application/bibtex; charset=utf-8',
      'Content-Disposition': 'attachment; filename="docia-publications.bib"',
      'X-Content-Type-Options': 'nosniff',
      ETag: etag,
    }
    if (isNotModified(request, etag)) return new Response(null, { status: 304, headers })
    const body = Object.keys(snapshot.bibtex).sort().map((key) => snapshot.bibtex[key]).join('\n')
    return new Response(body, { headers })
  } catch (error) {
    return publicError(error)
  }
}
