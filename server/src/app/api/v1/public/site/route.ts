import { createSiteEnvelope } from '../../../../../../../shared/public-contract.ts'
import { getCms } from '../../../../../services/payload.ts'
import { assertNoPublicQuery, isNotModified, NO_CACHE, publicEtag, publicError } from '../../../../../services/public-http.ts'
import { readPublicSnapshot } from '../../../../../services/snapshot.ts'

export const dynamic = 'force-dynamic'

export async function GET(request: Request): Promise<Response> {
  try {
    assertNoPublicQuery(request)
    const snapshot = await readPublicSnapshot(await getCms())
    const body = createSiteEnvelope(snapshot.revision, snapshot.site)
    const etag = publicEtag(snapshot.revision)
    const headers = { 'Cache-Control': NO_CACHE, ETag: etag }
    if (isNotModified(request, etag)) return new Response(null, { status: 304, headers })
    return Response.json(body, { headers })
  } catch (error) {
    return publicError(error)
  }
}
