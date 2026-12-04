import { APIError, type CollectionConfig } from 'payload'
import { normalizeDoi } from '../../../shared/publications.ts'
import { workflowAdminComponents } from '../admin/components.ts'
import { contentCreate, contentRead, contentReadVersions, contentUpdate, denyAll } from '../access/roles.ts'
import { ownershipAndReviewFields } from '../fields/content.ts'
import { beforeContentChange, beforeContentOperation } from '../fields/workflow-hooks.ts'

export const Publications: CollectionConfig = {
  slug: 'publications',
  labels: { singular: '学术论文', plural: '学术论文' },
  admin: {
    useAsTitle: 'title',
    group: '内容管理',
    defaultColumns: ['citationKey', 'title', 'year', 'review.state'],
    description: '作者数组顺序就是引用顺序。成员关系必须逐项确认，不使用姓名猜测。',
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
  hooks: {
    beforeOperation: [beforeContentOperation],
    beforeValidate: [
      ({ data, originalDoc, operation }) => {
        if (!data) return data
        if (operation === 'update' && originalDoc?.citationKey && data.citationKey != null && data.citationKey !== originalDoc.citationKey) {
          throw new APIError('citation key 创建后不可修改。', 400)
        }
        if (data.doi) {
          try {
            data.doi = normalizeDoi(data.doi)
          } catch {
            throw new APIError('DOI 格式无效。', 400)
          }
        }
        for (const author of data.authors || []) {
          if (author.member && author.memberConfirmed !== true) {
            throw new APIError('作者与成员的关联必须显式确认。', 400)
          }
        }
        return data
      },
    ],
    beforeChange: [beforeContentChange],
  },
  fields: [
    { name: 'citationKey', label: 'Citation key（稳定且不可改）', type: 'text', required: true, unique: true, index: true },
    { name: 'title', label: '英文题录标题', type: 'text', required: true },
    { name: 'year', label: '年份', type: 'number', required: true, min: 1000, max: 3000 },
    {
      name: 'entryType',
      label: 'BibTeX 类型',
      type: 'select',
      required: true,
      options: ['article', 'inproceedings', 'misc', 'techreport'].map((value) => ({ label: value, value })),
    },
    { name: 'venue', label: '期刊 / 会议 / 机构', type: 'text' },
    { name: 'doi', label: 'DOI（保存时归一化）', type: 'text', unique: true, index: true },
    {
      name: 'authors',
      label: '有序作者（包括外部合作者）',
      type: 'array',
      required: true,
      minRows: 1,
      fields: [
        { name: 'displayName', label: '原文显示姓名', type: 'text', required: true },
        { name: 'parsedName', label: '解析姓名（来源数据）', type: 'json', admin: { readOnly: true } },
        {
          name: 'member',
          label: '确认的成员档案（可空）',
          type: 'relationship',
          relationTo: 'people',
        },
        {
          name: 'memberConfirmed',
          label: '已人工确认此作者位置与成员的关系',
          type: 'checkbox',
          defaultValue: false,
        },
      ],
    },
    {
      name: 'relatedMembers',
      label: '旧来源明确列出的成员（不等于作者位置匹配）',
      type: 'relationship',
      relationTo: 'people',
      hasMany: true,
    },
    {
      name: 'relatedResearch',
      label: '关联研究方向（有序）',
      type: 'relationship',
      relationTo: 'research-areas',
      hasMany: true,
    },
    { name: 'originalBibtex', label: '原始 BibTeX（溯源）', type: 'textarea', required: true },
    { name: 'resolvedBibtex', label: '自包含 BibTeX（公开导出）', type: 'textarea', required: true },
    { name: 'url', label: '公开链接', type: 'text' },
    { name: 'volume', label: '卷', type: 'text' },
    { name: 'number', label: '期', type: 'text' },
    { name: 'pages', label: '页码', type: 'text' },
    { name: 'publisher', label: '出版者', type: 'text' },
    { name: 'note', label: '题录备注', type: 'text' },
    {
      name: 'academicStatus',
      label: '学术状态（不同于发布状态）',
      type: 'select',
      required: true,
      defaultValue: 'published',
      options: [
        { label: '正式发表', value: 'published' },
        { label: '预印本', value: 'preprint' },
        { label: '已接收', value: 'accepted' },
      ],
    },
    { name: 'selected', label: '首页精选', type: 'checkbox', defaultValue: false },
    { name: 'order', label: '排序值', type: 'number', defaultValue: 100 },
    {
      name: 'links',
      label: '附加公开链接',
      type: 'array',
      fields: [
        { name: 'label', label: '名称', type: 'text', required: true },
        { name: 'url', label: 'http(s) 地址', type: 'text', required: true },
      ],
    },
    ...ownershipAndReviewFields(),
  ],
}
