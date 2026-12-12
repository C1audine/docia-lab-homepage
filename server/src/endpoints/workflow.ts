import type { Endpoint } from 'payload'
import {
  WORKFLOW_ACTIONS,
  WORKFLOW_COLLECTIONS,
  WORKFLOW_GLOBALS,
  WorkflowError,
  type WorkflowAction,
} from '../../../shared/workflow.ts'
import { executeWorkflow, type WorkflowTarget } from '../services/workflow.ts'

export const workflowEndpoint: Endpoint = {
  path: '/workflow/:action',
  method: 'post',
  handler: async (req) => {
    try {
      if (!req.user) return errorResponse(401, 'AUTH_REQUIRED', '需要登录')
      if (typeof req.json !== 'function') throw new WorkflowError(400, 'INVALID_BODY', 'JSON body is required')
      const body = await req.json() as Record<string, unknown>
      const action = String(req.routeParams?.action || '')
      if (!WORKFLOW_ACTIONS.includes(action as WorkflowAction)) {
        return errorResponse(404, 'NOT_FOUND', '未找到操作')
      }
      const target = parseTarget(body.target)
      const versionId = typeof body.versionId === 'string' ? body.versionId : ''
      const reason = typeof body.reason === 'string' ? body.reason : ''
      const result = await executeWorkflow({
        req,
        target,
        action: action as WorkflowAction,
        versionId,
        reason,
      })
      return Response.json(result, { status: 200, headers: { 'Cache-Control': 'no-store' } })
    } catch (error) {
      if (error instanceof WorkflowError) {
        return errorResponse(error.status, error.code, error.message, error.relations)
      }
      req.payload.logger.error('Workflow operation failed; transaction rolled back')
      return errorResponse(500, 'WORKFLOW_FAILED', '操作失败，未更改公开快照')
    }
  },
}

function parseTarget(value: unknown): WorkflowTarget {
  if (!value || typeof value !== 'object') throw new WorkflowError(400, 'INVALID_TARGET', 'Invalid target')
  const input = value as Record<string, unknown>
  if (input.kind === 'collection') {
    const slug = String(input.slug || '')
    if (!WORKFLOW_COLLECTIONS.includes(slug as never)) throw new WorkflowError(400, 'INVALID_TARGET', 'Invalid collection')
    if (typeof input.id !== 'string' || !input.id || input.id.length > 200) {
      throw new WorkflowError(400, 'INVALID_TARGET', 'Invalid record ID')
    }
    return { kind: 'collection', slug: slug as never, id: input.id }
  }
  if (input.kind === 'global') {
    const slug = String(input.slug || '')
    if (!WORKFLOW_GLOBALS.includes(slug as never)) throw new WorkflowError(400, 'INVALID_TARGET', 'Invalid global')
    return { kind: 'global', slug: slug as never }
  }
  throw new WorkflowError(400, 'INVALID_TARGET', 'Invalid target kind')
}

function errorResponse(status: number, code: string, message: string, relations?: WorkflowError['relations']): Response {
  return Response.json(
    { error: { code, message, relations } },
    { status, headers: { 'Cache-Control': 'no-store' } },
  )
}
