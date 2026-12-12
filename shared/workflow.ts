export const WORKFLOW_COLLECTIONS = [
  'people',
  'publications',
  'research-areas',
  'news',
  'honors',
  'gallery-albums',
  'media',
] as const
export const WORKFLOW_GLOBALS = ['site-settings', 'home-settings', 'recruitment'] as const
export const WORKFLOW_ACTIONS = ['submit', 'publish', 'withdraw'] as const

export type Role = 'editor' | 'publisher' | 'admin'
export type WorkflowAction = (typeof WORKFLOW_ACTIONS)[number]
export type ReviewState = 'draft' | 'inReview' | 'published' | 'withdrawn'
export type WorkflowUser = {
  id: string | number
  role?: Role
  active?: boolean
}

export function isActiveStaff(user: unknown): user is WorkflowUser {
  if (!user || typeof user !== 'object') return false
  const candidate = user as Partial<WorkflowUser>
  return candidate.active !== false && ['editor', 'publisher', 'admin'].includes(candidate.role || '')
}

export function canPublish(user: unknown): boolean {
  return isActiveStaff(user) && ['publisher', 'admin'].includes(user.role || '')
}

export function canSubmit(user: unknown, createdBy: unknown): boolean {
  if (!isActiveStaff(user)) return false
  return canPublish(user) || String(user.id) === String(createdBy ?? '')
}

export function assertVersionBinding(args: {
  requestedVersionId: unknown
  actualVersionId: unknown
  latestVersionId?: unknown
  actualParentId?: unknown
  expectedParentId?: unknown
}): void {
  if (!args.requestedVersionId || String(args.requestedVersionId) !== String(args.actualVersionId ?? '')) {
    throw new WorkflowError(409, 'VERSION_CONFLICT', 'The submitted version no longer matches')
  }
  if (
    args.latestVersionId != null &&
    String(args.latestVersionId) !== String(args.actualVersionId ?? '')
  ) {
    throw new WorkflowError(409, 'STALE_VERSION', 'A newer revision exists; reload and submit again')
  }
  if (
    args.expectedParentId != null &&
    String(args.actualParentId ?? '') !== String(args.expectedParentId)
  ) {
    throw new WorkflowError(409, 'VERSION_PARENT_MISMATCH', 'Version does not belong to this record')
  }
}

export function assertTransition(
  action: WorkflowAction,
  state: ReviewState,
): void {
  const allowed: Record<WorkflowAction, ReviewState[]> = {
    submit: ['draft', 'withdrawn'],
    publish: ['inReview'],
    withdraw: ['published'],
  }
  if (!allowed[action].includes(state)) {
    throw new WorkflowError(409, 'INVALID_TRANSITION', `${action} is not allowed from ${state}`)
  }
}

export function isNewsPublicAt(
  news: { eventDate?: string; publishAt?: string | null },
  now: Date,
): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(news.eventDate || '')) return false
  const today = now.toISOString().slice(0, 10)
  if ((news.eventDate as string) > today) return false
  if (news.publishAt) {
    const publishTime = Date.parse(news.publishAt)
    if (!Number.isFinite(publishTime) || publishTime > now.getTime()) return false
  }
  return true
}

export type UnpublishedRelation = {
  collection: 'people' | 'publications' | 'research-areas' | 'media'
  id: string
  label: string
}

export class WorkflowError extends Error {
  status: number
  code: string

  relations?: UnpublishedRelation[]

  constructor(status: number, code: string, message: string, relations?: UnpublishedRelation[]) {
    super(message)
    this.relations = relations
    this.name = 'WorkflowError'
    this.status = status
    this.code = code
  }
}
