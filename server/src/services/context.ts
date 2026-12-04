import type { PayloadRequest } from 'payload'

export type WorkflowContext = {
  action: 'submit' | 'publish' | 'withdraw'
  target: string
  versionId: string
}

export function requestWithContext(
  req: Partial<PayloadRequest>,
  context: Record<string, unknown>,
): Partial<PayloadRequest> {
  return {
    ...req,
    context: {
      ...(req.context || {}),
      ...context,
    },
  }
}

export function workflowRequest(
  req: Partial<PayloadRequest>,
  workflow: WorkflowContext,
): Partial<PayloadRequest> {
  return requestWithContext(req, { dociaWorkflow: workflow })
}

export function workflowAction(req: Partial<PayloadRequest>): string {
  const context = req.context?.dociaWorkflow as Partial<WorkflowContext> | undefined
  return context?.action || ''
}

export function isSnapshotWriter(req: Partial<PayloadRequest>): boolean {
  return req.context?.dociaSnapshot === 'write'
}

export function isSnapshotReader(req: Partial<PayloadRequest>): boolean {
  return req.context?.dociaSnapshot === 'read'
}

export function isAuditWriter(req: Partial<PayloadRequest>): boolean {
  return req.context?.dociaAudit === 'publish-or-withdraw'
}
