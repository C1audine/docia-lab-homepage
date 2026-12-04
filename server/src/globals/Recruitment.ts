import type { GlobalConfig } from 'payload'
import { workflowGlobalAdminComponents } from '../admin/components.ts'
import { globalUpdate, staffRead } from '../access/roles.ts'
import { bilingualText, ownershipAndReviewFields } from '../fields/content.ts'
import { beforeGlobalChange, beforeGlobalOperation } from '../fields/workflow-hooks.ts'

export const Recruitment: GlobalConfig = {
  slug: 'recruitment',
  label: '招生与合作',
  admin: {
    group: '设置',
    description: '无确认信息时不展示；draft 内容不会进入公开快照。',
    components: workflowGlobalAdminComponents,
  },
  access: { read: staffRead, readVersions: staffRead, update: globalUpdate },
  versions: { drafts: { autosave: false, validate: true }, max: 100 },
  hooks: { beforeOperation: [beforeGlobalOperation], beforeChange: [beforeGlobalChange] },
  fields: [
    bilingualText('title', '标题'),
    bilingualText('body', '正文（受控文本/Markdown 源）', { long: true }),
    { name: 'lastConfirmedAt', label: '最近确认日期', type: 'date', required: true, index: true },
    { name: 'contact', label: '联系说明', type: 'textarea', required: false },
    ...ownershipAndReviewFields(),
  ],
}
