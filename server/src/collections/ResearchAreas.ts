import type { CollectionConfig } from 'payload'
import { workflowAdminComponents } from '../admin/components.ts'
import { contentCreate, contentRead, contentReadVersions, contentUpdate, denyAll } from '../access/roles.ts'
import { bilingualText, ownershipAndReviewFields } from '../fields/content.ts'
import { beforeContentChange, beforeContentOperation } from '../fields/workflow-hooks.ts'

export const ResearchAreas: CollectionConfig = {
  slug: 'research-areas',
  labels: { singular: '研究方向', plural: '研究方向' },
  admin: {
    useAsTitle: 'slug',
    group: '内容管理',
    defaultColumns: ['slug', 'title', 'demo', 'review.state'],
    description: '正文只保存受控文本；交互实验算法由前端代码注册，数据库只允许已有 demo key。',
    components: workflowAdminComponents,
  },
  access: {
    read: contentRead,
    readVersions: contentReadVersions,
    create: contentCreate,
    update: contentUpdate,
    delete: denyAll,
  },
  versions: { drafts: { autosave: false, validate: true }, maxPerDoc: 100 },
  hooks: { beforeOperation: [beforeContentOperation], beforeChange: [beforeContentChange] },
  fields: [
    { name: 'slug', label: '稳定 ID / 来源文件名', type: 'text', required: true, unique: true, index: true },
    bilingualText('title', '标题'),
    bilingualText('summary', '列表摘要', { long: true, required: false }),
    bilingualText('question', '研究问题', { long: true, required: false }),
    bilingualText('body', '正文（受控文本/Markdown 源）', { long: true }),
    {
      name: 'icon',
      label: '图标',
      type: 'select',
      required: true,
      defaultValue: 'network',
      options: ['network', 'agents', 'contour'].map((value) => ({ label: value, value })),
    },
    {
      name: 'demo',
      label: '交互实验（仅代码已注册的 key）',
      type: 'select',
      options: ['', 'network', 'distributed', 'optimizer'].map((value) => ({ label: value || '（无）', value })),
    },
    { name: 'image', label: '配图（须已发布）', type: 'upload', relationTo: 'media' },
    {
      name: 'relatedPublications',
      label: '关联论文（按显示优先级排序）',
      type: 'relationship',
      relationTo: 'publications',
      hasMany: true,
    },
    { name: 'order', label: '排序值', type: 'number', defaultValue: 100 },
    ...ownershipAndReviewFields(),
  ],
}
