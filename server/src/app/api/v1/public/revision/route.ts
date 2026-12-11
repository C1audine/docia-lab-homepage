import { createRevisionDto } from '../../../../../../../shared/public-contract.ts'
import { getCms } from '../../../../../services/payload.ts'
import { assertNoPublicQuery, NO_CACHE, publicError } from '../../../../../services/public-http.ts'
import { readPublicSnapshotRevision } from '../../../../../services/snapshot.ts'

// 同一页面会反复检查发布状态，每次请求都读取数据库中的当前修订号。
export const dynamic = 'force-dynamic'

export async function GET(request: Request): Promise<Response> {
  try {
    assertNoPublicQuery(request)
    // 这是轮询使用的轻量接口。修订号变化时，前端才请求完整的站点快照。
    const revision = await readPublicSnapshotRevision(await getCms())
    return Response.json(createRevisionDto(revision), {
      headers: { 'Cache-Control': NO_CACHE },
    })
  } catch (error) {
    return publicError(error)
  }
}
