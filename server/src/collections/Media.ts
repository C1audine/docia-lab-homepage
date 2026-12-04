import path from 'node:path'
import type { CollectionConfig } from 'payload'
import { isActiveStaff } from '../../../shared/workflow.ts'
import { workflowAdminComponents } from '../admin/components.ts'
import { contentCreate, contentRead, contentReadVersions, contentUpdate, denyAll } from '../access/roles.ts'
import { bilingualText, ownershipAndReviewFields } from '../fields/content.ts'
import { beforeContentChange, beforeContentOperation } from '../fields/workflow-hooks.ts'

export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: '媒体', plural: '媒体库' },
  admin: {
    group: '内容管理',
    description: '原始文件不公开；访客只能读取公开快照中仍被引用的文件。',
    components: workflowAdminComponents,
  },
  access: {
    read: contentRead,
    readVersions: contentReadVersions,
    create: contentCreate,
    update: contentUpdate,
    delete: denyAll,
  },
  upload: {
    staticDir: path.resolve(process.env.MEDIA_DIR || './media'),
    mimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
    pasteURL: false,
    withMetadata: false,
    handlers: [
      (req, { doc }) => {
        const user = req.user
        const media = doc as typeof doc & { _status?: string; createdBy?: unknown }
        const owner = (media.createdBy as { id?: unknown } | undefined)?.id || media.createdBy
        const allowed = isActiveStaff(user) && (
          ['publisher', 'admin'].includes(String(user.role)) ||
          media._status === 'published' ||
          String(owner || '') === String(user.id)
        )
        if (!allowed) return new Response('Not found', { status: 404 })
        return undefined
      },
    ],
    modifyResponseHeaders: ({ headers }) => {
      headers.set('Cache-Control', 'private, no-store')
      headers.set('X-Content-Type-Options', 'nosniff')
      return headers
    },
  },
  versions: { drafts: { autosave: false, validate: true }, maxPerDoc: 100 },
  hooks: { beforeOperation: [beforeContentOperation], beforeChange: [beforeContentChange] },
  fields: [
    bilingualText('alt', '替代文本', { required: false }),
    { name: 'credit', label: '来源 / 版权说明', type: 'text' },
    ...ownershipAndReviewFields(),
  ],
}
