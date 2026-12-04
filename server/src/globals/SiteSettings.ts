import type { GlobalConfig } from 'payload'
import { workflowGlobalAdminComponents } from '../admin/components.ts'
import { globalUpdate, isAdminField, staffRead } from '../access/roles.ts'
import { bilingualText, ownershipAndReviewFields } from '../fields/content.ts'
import { beforeGlobalChange, beforeGlobalOperation } from '../fields/workflow-hooks.ts'
import { workflowAction } from '../services/context.ts'

export const SiteSettings: GlobalConfig = {
  slug: 'site-settings',
  label: '网站基本信息',
  admin: { group: '设置', components: workflowGlobalAdminComponents },
  access: { read: staffRead, readVersions: staffRead, update: globalUpdate },
  versions: { drafts: { autosave: false, validate: true }, max: 100 },
  hooks: { beforeOperation: [beforeGlobalOperation], beforeChange: [beforeGlobalChange] },
  fields: [
    { name: 'labName', label: '站点简称', type: 'text', required: true, defaultValue: 'DOCIA Lab' },
    bilingualText('fullName', '实验室全名'),
    bilingualText('university', '学校'),
    { name: 'url', label: '站点 URL', type: 'text', required: true },
    {
      name: 'defaultLanguage',
      label: '默认语言',
      type: 'select',
      required: true,
      defaultValue: 'en',
      options: [
        { label: 'English', value: 'en' },
        { label: '中文', value: 'zh' },
      ],
    },
    { name: 'contact', label: '公开联系信息（仅公开字段）', type: 'json', required: true },
    { name: 'social', label: '公开社交链接', type: 'json' },
    {
      name: 'presentation',
      label: '现有前端展示配置快照（非内容字段）',
      type: 'json',
      required: true,
      access: {
        update: (args) => isAdminField(args) || ['submit', 'publish'].includes(workflowAction(args.req)),
      },
      admin: { description: 'Phase 0 为兼容现有前端而保存的受控配置；不包含密钥，后续仍由开发者管理。' },
    },
    ...ownershipAndReviewFields(),
  ],
}
