import type { PayloadRequest, Where } from 'payload'
import {
  assertTransition,
  assertVersionBinding,
  canPublish,
  canSubmit,
  isNewsPublicAt,
  WorkflowError,
  type ReviewState,
  type UnpublishedRelation,
  type WorkflowAction,
  type WORKFLOW_COLLECTIONS,
  type WORKFLOW_GLOBALS,
} from '../../../shared/workflow.ts'
import { requestWithContext, workflowRequest } from './context.ts'
import { contentFingerprint } from './fingerprint.ts'
import { rebuildPublicSnapshot } from './snapshot.ts'
import { withPublicationTransaction } from './transaction.ts'

export type WorkflowTarget =
  | { kind: 'collection'; slug: (typeof WORKFLOW_COLLECTIONS)[number]; id: string }
  | { kind: 'global'; slug: (typeof WORKFLOW_GLOBALS)[number] }

type Version = {
  id: string
  latest?: boolean
  parent?: string | number
  version: Record<string, any>
}

export async function executeWorkflow(args: {
  req: Partial<PayloadRequest>
  target: WorkflowTarget
  action: WorkflowAction
  versionId: string
  reason?: string
}): Promise<{ versionId: string; state: ReviewState; revision?: string }> {
  const { req, target, action, versionId, reason = '' } = args
  if (!req.user) throw new WorkflowError(401, 'AUTH_REQUIRED', 'Authentication is required')
  if ((action === 'publish' || action === 'withdraw') && !canPublish(req.user)) {
    throw new WorkflowError(403, 'PUBLISH_FORBIDDEN', 'Publisher or admin role is required')
  }
  if (reason.length > 1000) throw new WorkflowError(400, 'INVALID_REASON', 'Reason is too long')
  const targetName = target.kind === 'collection' ? `${target.slug}:${target.id}` : target.slug

  return withPublicationTransaction(
    workflowRequest(req, { action, target: targetName, versionId }),
    async (transactionReq) => {
      const bound = await findBoundVersion(transactionReq, target, versionId)
      const currentState = reviewState(bound.version)
      assertTransition(action, currentState)

      if (action === 'submit') {
        if (bound.version._status !== 'draft' || !canSubmit(req.user, bound.version.createdBy)) {
          throw new WorkflowError(403, 'SUBMIT_FORBIDDEN', 'Only the owner or a publisher can submit this draft')
        }
        const hash = contentFingerprint(bound.version)
        await updateTarget(transactionReq, target, {
          ...versionData(bound.version),
          _status: 'draft',
          review: {
            ...bound.version.review,
            state: 'inReview',
            submittedVersionId: versionId,
            contentHash: hash,
            submittedBy: req.user!.id,
            submittedAt: new Date().toISOString(),
          },
        }, true)
        const submitted = await findLatestVersion(transactionReq, target)
        return { versionId: submitted.id, state: 'inReview' }
      }

      if (action === 'publish') {
        if (bound.version._status !== 'draft' || !bound.version.review?.submittedVersionId) {
          throw new WorkflowError(409, 'NOT_SUBMITTED', 'The selected version was not submitted')
        }
        if (contentFingerprint(bound.version) !== bound.version.review.contentHash) {
          throw new WorkflowError(409, 'REVIEW_CONTENT_CHANGED', 'Content changed after submission')
        }
        await validatePublishable(transactionReq, target, bound.version)
      } else if (bound.version._status !== 'published') {
        throw new WorkflowError(409, 'NOT_PUBLISHED', 'The selected version is not published')
      }

      const now = new Date().toISOString()
      await updateTarget(transactionReq, target, {
        ...versionData(bound.version),
        _status: action === 'publish' ? 'published' : 'draft',
        review: {
          ...bound.version.review,
          state: action === 'publish' ? 'published' : 'withdrawn',
          ...(action === 'publish' ? { publishedBy: req.user!.id, publishedAt: now } : {}),
        },
      }, false)
      const resultingVersion = await findLatestVersion(transactionReq, target)
      const snapshot = await rebuildPublicSnapshot(transactionReq)
      await transactionReq.payload!.create({
        collection: 'content-events',
        data: {
          actor: req.user!.id,
          entityType: target.kind === 'collection' ? target.slug : `global:${target.slug}`,
          entityId: target.kind === 'collection' ? target.id : target.slug,
          action,
          fromRevision: snapshot.fromRevision,
          toRevision: snapshot.toRevision,
          versionId: action === 'publish' ? resultingVersion.id : versionId,
          reason,
          time: now,
        },
        overrideAccess: false,
        req: requestWithContext(transactionReq, { dociaAudit: 'publish-or-withdraw' }),
      })
      return {
        versionId: resultingVersion.id,
        state: action === 'publish' ? 'published' : 'withdrawn',
        revision: String(snapshot.toRevision),
      }
    },
  )
}

async function findBoundVersion(
  req: Partial<PayloadRequest>,
  target: WorkflowTarget,
  versionId: string,
): Promise<Version> {
  if (!versionId || versionId.length > 200) {
    throw new WorkflowError(400, 'VERSION_REQUIRED', 'A specific versionId is required')
  }
  const where = (target.kind === 'collection'
    ? { and: [{ id: { equals: versionId } }, { parent: { equals: target.id } }, { latest: { equals: true } }] }
    : { and: [{ id: { equals: versionId } }, { latest: { equals: true } }] }) as Where
  const result = target.kind === 'collection'
    ? await req.payload!.findVersions({
      collection: target.slug,
      where,
      depth: 0,
      limit: 1,
      overrideAccess: false,
      req,
      showHiddenFields: true,
    })
    : await req.payload!.findGlobalVersions({
      slug: target.slug,
      where,
      depth: 0,
      limit: 1,
      overrideAccess: false,
      req,
      showHiddenFields: true,
    })
  const version = result.docs[0] as unknown as Version | undefined
  assertVersionBinding({
    requestedVersionId: versionId,
    actualVersionId: version?.id,
    latestVersionId: version?.latest === false ? 'stale' : version?.id,
    actualParentId: version?.parent,
    expectedParentId: target.kind === 'collection' ? target.id : undefined,
  })
  if (!version) throw new WorkflowError(409, 'STALE_VERSION', 'Version is missing, stale, or not accessible')
  return version
}

async function findLatestVersion(
  req: Partial<PayloadRequest>,
  target: WorkflowTarget,
): Promise<Version> {
  const where = (target.kind === 'collection'
    ? { and: [{ parent: { equals: target.id } }, { latest: { equals: true } }] }
    : { latest: { equals: true } }) as Where
  const result = target.kind === 'collection'
    ? await req.payload!.findVersions({ collection: target.slug, where, depth: 0, limit: 1, overrideAccess: false, req, showHiddenFields: true })
    : await req.payload!.findGlobalVersions({ slug: target.slug, where, depth: 0, limit: 1, overrideAccess: false, req, showHiddenFields: true })
  const latest = result.docs[0] as unknown as Version | undefined
  if (!latest) throw new WorkflowError(409, 'VERSION_WRITE_FAILED', 'Could not verify the resulting version')
  return latest
}

function updateTarget(
  req: Partial<PayloadRequest>,
  target: WorkflowTarget,
  data: Record<string, unknown>,
  draft: boolean,
): Promise<unknown> {
  if (target.kind === 'collection') {
    return req.payload!.update({
      collection: target.slug,
      id: target.id,
      data,
      draft,
      depth: 0,
      overrideAccess: false,
      // 跨页全选的查询可能命中其他人正在编辑的记录，批量操作须遵守其编辑锁。
      overrideLock: req.context?.dociaBulkPublish !== true,
      req,
    })
  }
  return req.payload!.updateGlobal({
    slug: target.slug,
    data,
    draft,
    depth: 0,
    overrideAccess: false,
    req,
  })
}

function versionData(version: Record<string, unknown>): Record<string, unknown> {
  const { id: _id, createdAt: _createdAt, updatedAt: _updatedAt, globalType: _globalType, ...data } = version
  return data
}

function reviewState(version: Record<string, any>): ReviewState {
  return version.review?.state || (version._status === 'published' ? 'published' : 'draft')
}

async function validatePublishable(
  req: Partial<PayloadRequest>,
  target: WorkflowTarget,
  version: Record<string, any>,
): Promise<void> {
  // 同一记录可能同时出现在多个字段（例如论文作者与关联成员），只检查和展示一次。
  const pending: UnpublishedRelation[] = []
  const checked = new Set<string>()
  async function check(collection: UnpublishedRelation['collection'], relations: unknown, field: string) {
    if (!Array.isArray(relations)) return
    for (const relation of relations) {
      const id = String(relation?.id ?? relation)
      const key = collection + '/' + id
      if (checked.has(key)) continue
      checked.add(key)
      // 沿用已发布基线判断，已公开记录存在更新草稿时不应阻止引用。
      const doc = await req.payload!.findByID({
        collection, id, draft: false, depth: 0, overrideAccess: false, req,
      }) as Record<string, any>
      if (doc._status === 'published' && doc.review?.state === 'published') continue
      const title = doc.filename || doc.name?.zh || doc.name?.en ||
        (typeof doc.title === 'string' ? doc.title : doc.title?.zh || doc.title?.en) || doc.citationKey || doc.slug
      pending.push({ collection, id, label: field + ' #' + id + (title ? ' · ' + title : '') })
    }
  }

  if (target.kind === 'collection' && target.slug === 'news') {
    const eventDate = String(version.eventDate || '').slice(0, 10)
    if (!isNewsPublicAt({ eventDate, publishAt: version.publishAt }, new Date())) {
      throw new WorkflowError(409, 'NEWS_NOT_YET_PUBLIC', 'Future event dates and publishAt values cannot be published')
    }
    await check('publications', version.relatedPublications, '关联论文')
    await check('media', version.image ? [version.image] : [], '新闻图片')
  }
  if (target.kind === 'collection' && target.slug === 'people') {
    await check('media', version.photo ? [version.photo] : [], '头像')
  }
  if (target.kind === 'collection' && target.slug === 'publications') {
    await check('people', version.relatedMembers, '关联成员')
    await check('people', (version.authors || []).map((author: Record<string, unknown>) => author.member).filter(Boolean), '论文作者')
    await check('research-areas', version.relatedResearch, '研究方向')
  }
  if (target.kind === 'collection' && target.slug === 'research-areas') {
    await check('publications', version.relatedPublications, '关联论文')
    await check('media', version.image ? [version.image] : [], '研究方向图片')
  }
  if (target.kind === 'collection' && target.slug === 'honors') {
    await check('people', version.recipients, '获奖人员')
    await check('publications', version.relatedPublication ? [version.relatedPublication] : [], '关联论文')
    await check('media', version.image ? [version.image] : [], '荣誉图片')
  }
  if (target.kind === 'collection' && target.slug === 'gallery-albums') {
    await check('media', version.cover ? [version.cover] : [], '相册封面')
    await check(
      'media',
      (version.photos || []).map((photo: Record<string, unknown>) => photo.image).filter(Boolean),
      '相册图片',
    )
  }
  if (pending.length) {
    throw new WorkflowError(409, 'UNPUBLISHED_RELATION', '请先发布以下关联记录，再回来重试。', pending)
  }
  if (target.kind === 'global' && target.slug === 'recruitment') {
    const confirmedAt = dateOnlyDate(version.lastConfirmedAt)
    if (!confirmedAt || confirmedAt > new Date().toISOString().slice(0, 10)) {
      throw new WorkflowError(409, 'RECRUITMENT_NOT_CONFIRMED', 'Recruitment information needs a valid confirmation date')
    }
  }
}

function dateOnlyDate(value: unknown): string {
  const text = String(value || '')
  return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : ''
}
