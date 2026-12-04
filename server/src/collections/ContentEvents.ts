import { APIError, type Access, type CollectionConfig } from 'payload'
import { canPublish } from '../../../shared/workflow.ts'
import { denyAll, isAdmin } from '../access/roles.ts'
import { isAuditWriter } from '../services/context.ts'

const auditCreate: Access = ({ req }) => canPublish(req.user) && isAuditWriter(req)

export const ContentEvents: CollectionConfig = {
  slug: 'content-events',
  labels: { singular: '内容事件', plural: '发布审计日志' },
  admin: {
    group: '系统管理',
    defaultColumns: ['createdAt', 'actor', 'entityType', 'entityId', 'action', 'toRevision'],
    description: '追加式审计：任何角色都不能修改或删除事件。',
  },
  access: {
    read: isAdmin,
    create: auditCreate,
    update: denyAll,
    delete: denyAll,
  },
  hooks: {
    beforeOperation: [
      ({ operation }) => {
        if (operation === 'update' || operation === 'delete') {
          throw new APIError('审计事件为追加式，不允许修改或删除。', 403)
        }
      },
    ],
  },
  fields: [
    { name: 'actor', label: '操作人', type: 'relationship', relationTo: 'users', required: true },
    { name: 'entityType', label: '实体类型', type: 'text', required: true },
    { name: 'entityId', label: '实体 ID / Global slug', type: 'text', required: true },
    {
      name: 'action',
      label: '操作',
      type: 'select',
      required: true,
      options: [
        { label: '发布', value: 'publish' },
        { label: '撤回', value: 'withdraw' },
      ],
    },
    { name: 'fromRevision', label: '原公开修订', type: 'number', required: true, min: 0 },
    { name: 'toRevision', label: '新公开修订', type: 'number', required: true, min: 1 },
    { name: 'versionId', label: '绑定的版本 ID', type: 'text', required: true },
    { name: 'reason', label: '原因 / 备注', type: 'textarea' },
    { name: 'time', label: '操作时间', type: 'date', required: true },
  ],
}
