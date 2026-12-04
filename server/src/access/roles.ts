import type { Access, FieldAccess, Where } from 'payload'
import { canPublish, isActiveStaff } from '../../../shared/workflow.ts'
import { workflowAction } from '../services/context.ts'

export const isAdmin: Access = ({ req }) =>
  isActiveStaff(req.user) && req.user.role === 'admin'

export const isAdminField: FieldAccess = ({ req }) =>
  isActiveStaff(req.user) && req.user.role === 'admin'

export const isSelfOrAdmin: Access = ({ req, id }) => {
  if (!isActiveStaff(req.user)) return false
  if (req.user.role === 'admin') return true
  return id != null && String(id) === String(req.user.id)
}

export const denyAll: Access = () => false

export const contentRead: Access = ({ req }) => {
  if (!isActiveStaff(req.user)) return false
  if (canPublish(req.user)) return true
  return {
    or: [
      { createdBy: { equals: req.user.id } },
      { _status: { equals: 'published' } },
    ],
  } as Where
}

export const contentReadVersions: Access = ({ req }) => {
  if (!isActiveStaff(req.user)) return false
  if (canPublish(req.user)) return true
  return {
    or: [
      { 'version.createdBy': { equals: req.user.id } },
      { 'version._status': { equals: 'published' } },
    ],
  } as Where
}

export const contentCreate: Access = ({ req, data }) => {
  if (!isActiveStaff(req.user)) return false
  return data?._status !== 'published'
}

export const contentUpdate: Access = ({ req, data }) => {
  if (!isActiveStaff(req.user)) return false
  if (data?._status === 'published') {
    return canPublish(req.user) && workflowAction(req) === 'publish'
  }
  if (canPublish(req.user)) return true
  return { createdBy: { equals: req.user.id } }
}

export const staffRead: Access = ({ req }) => isActiveStaff(req.user)

export const globalUpdate: Access = ({ req, data }) => {
  if (!isActiveStaff(req.user)) return false
  if (data?._status === 'published') {
    return canPublish(req.user) && workflowAction(req) === 'publish'
  }
  return true
}
