import type { GlobalConfig } from 'payload'
import { workflowGlobalAdminComponents } from '../admin/components.ts'
import { globalUpdate, staffRead } from '../access/roles.ts'
import { ownershipAndReviewFields } from '../fields/content.ts'
import { beforeGlobalChange, beforeGlobalOperation } from '../fields/workflow-hooks.ts'

export const HomeSettings: GlobalConfig = {
  slug: 'home-settings',
  label: '首页设置',
  admin: { group: '设置', components: workflowGlobalAdminComponents },
  access: { read: staffRead, readVersions: staffRead, update: globalUpdate },
  versions: { drafts: { autosave: false, validate: true }, max: 100 },
  hooks: { beforeOperation: [beforeGlobalOperation], beforeChange: [beforeGlobalChange] },
  fields: [
    { name: 'researchEnabled', label: '显示研究方向', type: 'checkbox', defaultValue: true },
    { name: 'selectedPublicationsEnabled', label: '显示精选论文', type: 'checkbox', defaultValue: true },
    { name: 'selectedPublicationsCount', label: '精选论文数量', type: 'number', required: true, min: 0, max: 12, defaultValue: 2 },
    { name: 'momentsEnabled', label: '显示相册', type: 'checkbox', defaultValue: true },
    { name: 'momentsCount', label: '相册照片数量', type: 'number', required: true, min: 0, max: 12, defaultValue: 3 },
    ...ownershipAndReviewFields(),
  ],
}
