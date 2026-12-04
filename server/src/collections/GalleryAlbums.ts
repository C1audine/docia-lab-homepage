import type { CollectionConfig } from 'payload'
import { workflowAdminComponents } from '../admin/components.ts'
import { contentCreate, contentRead, contentReadVersions, contentUpdate, denyAll } from '../access/roles.ts'
import { bilingualText, ownershipAndReviewFields } from '../fields/content.ts'
import { beforeContentChange, beforeContentOperation } from '../fields/workflow-hooks.ts'

export const GalleryAlbums: CollectionConfig = {
  slug: 'gallery-albums',
  labels: { singular: '相册', plural: '相册与媒体' },
  admin: {
    group: '内容管理',
    useAsTitle: 'slug',
    defaultColumns: ['slug', 'title', 'eventDate', 'review.state'],
    description: '照片 ID 独立于数组顺序；重排照片不会改变公开链接。',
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
    { name: 'eventDate', label: '事件日期（未知可空，不编造）', type: 'date', index: true },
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
        { label: '未知', value: 'unknown' },
      ],
    },
    bilingualText('displayDate', '显示日期（历史精度）', { required: false }),
    bilingualText('title', '相册标题'),
    bilingualText('description', '相册说明', { long: true, required: false }),
    { name: 'cover', label: '封面（须已发布）', type: 'upload', relationTo: 'media' },
    {
      name: 'photos',
      label: '照片（顺序可调整）',
      type: 'array',
      fields: [
        { name: 'stableId', label: '照片稳定 ID（创建后不可依赖顺序）', type: 'text', required: true, index: true },
        { name: 'image', label: '图片（须已发布）', type: 'upload', relationTo: 'media', required: true },
        bilingualText('alt', '替代文本', { required: false }),
        { name: 'credit', label: '来源 / 版权', type: 'text' },
      ],
    },
    { name: 'order', label: '排序值', type: 'number', defaultValue: 100 },
    ...ownershipAndReviewFields(),
  ],
}
