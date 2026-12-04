import { createRevisionDto } from '../../../../../../../shared/public-contract.ts'
import { getCms } from '../../../../../services/payload.ts'
import { assertNoPublicQuery, NO_CACHE, publicError } from '../../../../../services/public-http.ts'
import { readPublicSnapshot } from '../../../../../services/snapshot.ts'

export const dynamic = 'force-dynamic'

export async function GET(request: Request): Promise<Response> {
  try {
    assertNoPublicQuery(request)
    const snapshot = await readPublicSnapshot(await getCms())
    return Response.json(createRevisionDto(snapshot.revision), {
      headers: { 'Cache-Control': NO_CACHE },
    })
  } catch (error) {
    return publicError(error)
  }
}
