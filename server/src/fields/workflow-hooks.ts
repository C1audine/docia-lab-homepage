import {
  APIError,
  type CollectionBeforeChangeHook,
  type CollectionBeforeOperationHook,
  type GlobalBeforeChangeHook,
  type GlobalBeforeOperationHook,
} from 'payload'
import { workflowAction } from '../services/context.ts'

type MutableData = Record<string, any>

function guardOperation(operation: string, args: unknown, req: Parameters<CollectionBeforeOperationHook>[0]['req']): void {
  if (operation === 'restoreVersion') {
    throw new APIError('版本恢复在本 PoC 中禁用；请新建草稿并重新审核。', 403)
  }
  if (operation !== 'create' && operation !== 'update') return
  const input = args as { data?: MutableData; draft?: boolean }
  const action = workflowAction(req)
  if (input.data?._status === 'published' && action !== 'publish') {
    throw new APIError('不能绕过审核服务直接发布。', 403)
  }
  if (!action && input.draft !== true) {
    throw new APIError('内容写入必须显式保存为草稿（draft=true）。', 403)
  }
  if (action === 'submit' && input.draft !== true) {
    throw new APIError('提交审核必须保留草稿版本。', 400)
  }
  if ((action === 'publish' || action === 'withdraw') && input.draft === true) {
    throw new APIError('发布或撤回必须更新当前发布基线。', 400)
  }
}

function changeData(
  data: MutableData | undefined,
  operation: 'create' | 'update',
  originalDoc: MutableData | undefined,
  req: Parameters<CollectionBeforeChangeHook>[0]['req'],
): MutableData {
  const result = { ...(data || {}) }
  const action = workflowAction(req)
  if (!req.user) throw new APIError('内容写入需要认证身份。', 401)

  if (operation === 'create') result.createdBy = req.user.id
  else if (originalDoc?.createdBy != null) result.createdBy = originalDoc.createdBy

  if (!action) {
    result._status = 'draft'
    result.review = {
      state: 'draft',
      submittedVersionId: null,
      contentHash: null,
      submittedBy: null,
      submittedAt: null,
      publishedBy: originalDoc?.review?.publishedBy || null,
      publishedAt: originalDoc?.review?.publishedAt || null,
    }
  } else if (action === 'submit') {
    result._status = 'draft'
  }
  return result
}

export const beforeContentOperation: CollectionBeforeOperationHook = ({ operation, args, req }) => {
  guardOperation(operation, args, req)
}

export const beforeGlobalOperation: GlobalBeforeOperationHook = ({ operation, args, req }) => {
  guardOperation(operation, args, req)
}

export const beforeContentChange: CollectionBeforeChangeHook = ({
  data,
  operation,
  originalDoc,
  req,
}) => changeData(data, operation, originalDoc, req)

export const beforeGlobalChange: GlobalBeforeChangeHook = ({
  data,
  originalDoc,
  req,
}) => changeData(data, originalDoc ? 'update' : 'create', originalDoc, req)
