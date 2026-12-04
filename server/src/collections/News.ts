import type { CollectionConfig } from 'payload'
import { workflowAdminComponents } from '../admin/components.ts'
import { contentCreate, contentRead, contentReadVersions, contentUpdate, denyAll } from '../access/roles.ts'
import { bilingualText, ownershipAndReviewFields } from '../fields/content.ts'
import { beforeContentChange, beforeContentOperation } from '../fields/workflow-hooks.ts'

export const News: CollectionConfig = {
  slug: 'news',
  labels: { singular: '新闻', plural: '新闻动态' },
  admin: {
    useAsTitle: 'slug',
    group: '内容管理',
    defaultColumns: ['slug', 'title', 'eventDate', 'publishAt', 'review.state'],
    description: '未来事件日期或未来 publishAt 均不会公开；本 PoC 不自动定时发布。',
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
    { name: 'eventDate', label: '事件日期', type: 'date', required: true, index: true },
    {
      name: 'datePrecision',
      label: '日期精度',
      type: 'select',
      required: true,
      defaultValue: 'day',
      options: [
        { label: '日', value: 'day' },
        { label: '月', value: 'month' },
        { label: '年', value: 'year' },
      ],
    },
    bilingualText('displayDate', '显示日期（历史精度）', { required: false }),
    bilingualText('title', '标题'),
    bilingualText('summary', '摘要', { long: true, required: false }),
    bilingualText('body', '正文（纯文本 / 受控 Markdown 源文本）', { long: true }),
    { name: 'featured', label: '重点新闻', type: 'checkbox', defaultValue: false },
    { name: 'image', label: '图片（须已发布）', type: 'upload', relationTo: 'media' },
    { name: 'externalUrl', label: '外部链接', type: 'text' },
    {
      name: 'relatedPublications',
      label: '相关论文',
      type: 'relationship',
      relationTo: 'publications',
      hasMany: true,
    },
    { name: 'publishAt', label: '不早于此时公开（不会自动发布）', type: 'date', index: true },
    { name: 'order', label: '排序值', type: 'number', defaultValue: 100 },
    ...ownershipAndReviewFields(),
  ],
}
