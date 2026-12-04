import { getCms } from '../../../../../../../services/payload.ts'
import { assertNoPublicQuery, NO_CACHE, publicError, PublicRequestError } from '../../../../../../../services/public-http.ts'
import { readPublicSnapshot } from '../../../../../../../services/snapshot.ts'

export const dynamic = 'force-dynamic'

export async function GET(
  request: Request,
  { params }: { params: Promise<{ key: string }> },
): Promise<Response> {
  try {
    assertNoPublicQuery(request)
    const { key } = await params
    const snapshot = await readPublicSnapshot(await getCms())
    const bibtex = snapshot.bibtex[key]
    if (!bibtex) throw new PublicRequestError(404, 'NOT_FOUND', 'Publication not found')
    return new Response(bibtex, {
      headers: {
        'Cache-Control': NO_CACHE,
        'Content-Type': 'application/bibtex; charset=utf-8',
        'Content-Disposition': 'attachment; filename="publication.bib"',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    return publicError(error)
  }
}
