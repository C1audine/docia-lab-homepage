import { appendVersionToQueryKey, Locked, parseParams, type Endpoint, type SanitizedConfig } from 'payload'
import { isActiveStaff, WORKFLOW_COLLECTIONS, WorkflowError } from '../../../shared/workflow.ts'
import { requestWithContext } from '../services/context.ts'
import { withPublicationTransaction } from '../services/transaction.ts'
import { executeWorkflow } from '../services/workflow.ts'

type Slug = (typeof WORKFLOW_COLLECTIONS)[number]

// Payload 自动附带 _status != published，即使空的 id.in 在序列化时被省略也会留下这项。
// 必须另有勾选 ID、跨页全选标记（id.not_equals 为空字符串）或有效的列表筛选条件。
function hasSelection(where: unknown): boolean {
  let selected = false
  function valid(filter: unknown): boolean {
    if (!filter || typeof filter !== 'object' || Array.isArray(filter)) return false
    const entries = Object.entries(filter)
    return entries.length > 0 && entries.every(([field, condition]) => {
      if (field === 'and' || field === 'or') {
        return Array.isArray(condition) && condition.length > 0 && condition.every(valid)
      }
      if (!condition || typeof condition !== 'object' || Array.isArray(condition)) return false
      const operators = Object.entries(condition)
      return operators.length > 0 && operators.every(([operator, value]) => {
        if (field === '_status' && operator === 'not_equals' && value === 'published') return true
        selected = true
        if (field === 'id' && operator === 'not_equals' && value === '') return true
        if (field === 'id' && operator === 'in') {
          const ids = Array.isArray(value) ? value : String(value).split(',')
          return ids.length > 0 && ids.every(id => /^[1-9]\d*$/.test(String(id)))
        }
        return Array.isArray(value) ? value.length > 0 : value != null && value !== ''
      })
    })
  }
  return valid(where) && selected
}

// Payload 的列表按钮与普通批量编辑共用 PATCH /集合名。仅包装集合根路径，
// 保留单条编辑、上传、普通批量修改和全局设置原有的处理器与权限检查。
export function enableBulkPublish(config: SanitizedConfig): SanitizedConfig {
  for (const slug of WORKFLOW_COLLECTIONS) {
    const collection = config.collections.find(item => item.slug === slug)
    if (!collection?.endpoints) continue
    // 默认端点对象由多个集合共享，不能直接修改原 handler。
    collection.endpoints = collection.endpoints.map(endpoint =>
      endpoint.method === 'patch' && endpoint.path === '/'
        ? { ...endpoint, handler: wrapPublish(slug, endpoint.handler) }
        : endpoint)
  }
  return config
}

function wrapPublish(slug: Slug, fallback: Endpoint['handler']): Endpoint['handler'] {
  return async req => {
    if (!req.clone || !req.headers.get('content-type')?.startsWith('application/json')) return fallback(req)
    // 读取副本，确保普通编辑仍可由 Payload 解析原始请求体。
    const data = await req.clone().json().catch(() => null)
    if (data?._status !== 'published' || Object.keys(data).length !== 1) return fallback(req)

    // 列表弹窗在错误时也会访问 docs.length，缺少 docs 会遮住具体错误。
    const fail = (status: number, message: string) =>
      Response.json({ docs: [], errors: [{ message }], message }, { status })

    if (!isActiveStaff(req.user) || req.user.role !== 'admin') return fail(403, '仅系统管理员可批量发布')
    let current = ''
    try {
      const { draft, where } = parseParams(req.query)
      if (!draft || !where || !hasSelection(where)) return fail(400, '请先选择要发布的记录')
      const docs = await withPublicationTransaction(req, async tx => {
        // 与 Payload 的草稿列表使用相同的字段映射，但同时获取并固定整批版本 ID。
        // 处理过程中如有新草稿，工作流会拒绝过期版本，避免把并发编辑的内容一并批准。
        const selected = await req.payload.findVersions({
          collection: slug, depth: 0, pagination: false,
          select: { parent: true, version: { review: { state: true } } },
          where: { and: [appendVersionToQueryKey(where), { latest: { equals: true } }, { 'version._status': { equals: 'draft' } }] },
          req: tx, overrideAccess: false,
        })
        const batchReq = requestWithContext(tx, { dociaBulkPublish: true })
        const published = []
        for (const latest of selected.docs) {
          current = slug + ' #' + latest.parent
          const target = { kind: 'collection', slug, id: String(latest.parent) } as const
          // 管理员点击确认即提交并批准所选草稿。待审核项沿用原提交版本及内容指纹。
          // 整批共用事务，任意一项校验失败时撤销本次提交、公开快照与审计记录。
          const args = { req: batchReq, target, reason: '管理员批量发布' }
          const versionId = latest.version.review?.state === 'inReview'
            ? String(latest.id)
            : (await executeWorkflow({ ...args, action: 'submit', versionId: String(latest.id) })).versionId
          await executeWorkflow({ ...args, action: 'publish', versionId: String(versionId) })
          published.push({ id: latest.parent })
        }
        return published
      })
      return Response.json({ docs, errors: [], message: '已发布 ' + docs.length + ' 条记录' })
    } catch (error) {
      if (error instanceof Locked) return fail(423, current + ' 正由其他用户编辑，整批未发布，请稍后重试')
      if (error instanceof WorkflowError) {
        const reasons: Record<string, string> = {
          UNPUBLISHED_RELATION: '请先发布关联记录：' + error.relations?.map(item => item.label).join('、'),
          NEWS_NOT_YET_PUBLIC: '新闻尚未到发布时间',
          REVIEW_CONTENT_CHANGED: '送审后内容已变化，请重新提交审核',
          VERSION_CONFLICT: '版本已变化，请刷新后重试',
        }
        const reason = reasons[error.code] || error.message
        return fail(error.status, current + ' 发布失败，整批未发布。' + reason)
      }
      req.payload.logger.error({ err: error }, '批量发布失败')
      return fail(500, current + ' 发布失败，整批未发布，请检查内容后重试')
    }
  }
}
