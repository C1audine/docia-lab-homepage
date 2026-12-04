import type { CollectionConfig } from 'payload'
import { workflowAdminComponents } from '../admin/components.ts'
import { contentCreate, contentRead, contentReadVersions, contentUpdate, denyAll } from '../access/roles.ts'
import { bilingualText, ownershipAndReviewFields } from '../fields/content.ts'
import { beforeContentChange, beforeContentOperation } from '../fields/workflow-hooks.ts'

export const Honors: CollectionConfig = {
  slug: 'honors',
  labels: { singular: '荣誉', plural: '荣誉成果' },
  admin: {
    group: '内容管理',
    useAsTitle: 'slug',
    defaultColumns: ['slug', 'title', 'eventDate', 'review.state'],
    description: '日期未知时不要编造；获奖人优先使用人员关系，外部获奖人使用文本。',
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
    bilingualText('title', '荣誉标题'),
    bilingualText('organization', '颁发机构', { required: false }),
    bilingualText('description', '说明', { long: true, required: false }),
    {
      name: 'recipients',
      label: '获奖人（成员/校友）',
      type: 'relationship',
      relationTo: 'people',
      hasMany: true,
    },
    bilingualText('recipientText', '外部或未知获奖人', { required: false }),
    {
      name: 'relatedPublication',
      label: '关联论文',
      type: 'relationship',
      relationTo: 'publications',
    },
    { name: 'image', label: '图片（须已发布）', type: 'upload', relationTo: 'media' },
    { name: 'link', label: '外部链接', type: 'text' },
    { name: 'order', label: '排序值', type: 'number', defaultValue: 100 },
    ...ownershipAndReviewFields(),
  ],
}
