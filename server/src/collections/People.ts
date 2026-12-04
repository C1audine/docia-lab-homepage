import type { CollectionConfig } from 'payload'
import { workflowAdminComponents } from '../admin/components.ts'
import { contentCreate, contentRead, contentReadVersions, contentUpdate, denyAll } from '../access/roles.ts'
import { bilingualText, ownershipAndReviewFields } from '../fields/content.ts'
import { beforeContentChange, beforeContentOperation } from '../fields/workflow-hooks.ts'

export const People: CollectionConfig = {
  slug: 'people',
  labels: { singular: '人员', plural: '人员与校友' },
  admin: {
    useAsTitle: 'slug',
    group: '内容管理',
    defaultColumns: ['slug', 'name', 'membershipStatus', 'review.state'],
    description: '在组与校友共用稳定 slug；公开邮箱必须单独确认。',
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
    bilingualText('name', '姓名'),
    {
      name: 'role',
      label: '学术角色',
      type: 'select',
      required: true,
      options: ['faculty', 'postdoc', 'phd', 'master', 'undergraduate', 'staff', 'visitor'].map((value) => ({ label: value, value })),
    },
    {
      name: 'membershipStatus',
      label: '在组状态',
      type: 'select',
      required: true,
      defaultValue: 'current',
      options: [
        { label: '在组', value: 'current' },
        { label: '校友', value: 'alumni' },
      ],
    },
    bilingualText('title', '显示头衔', { required: false }),
    bilingualText('affiliation', '单位', { required: false }),
    { name: 'startYear', label: '入学/加入年份', type: 'number', min: 1900, max: 3000 },
    { name: 'graduationYear', label: '毕业年份（未知可留空）', type: 'number', min: 1900, max: 3000 },
    bilingualText('degree', '学位', { required: false }),
    bilingualText('position', '当前职位', { required: false }),
    bilingualText('destination', '去向', { required: false }),
    bilingualText('location', '地点', { required: false }),
    { name: 'source', label: '来源链接', type: 'text' },
    {
      name: 'interests',
      label: '研究兴趣（有序）',
      type: 'array',
      fields: [bilingualText('value', '兴趣')],
    },
    { name: 'email', label: '邮箱（默认不公开）', type: 'email' },
    { name: 'emailPublic', label: '确认公开邮箱', type: 'checkbox', defaultValue: false },
    { name: 'website', label: '个人主页', type: 'text' },
    bilingualText('websiteLabel', '主页链接文字', { required: false }),
    { name: 'scholarUrl', label: 'Google Scholar', type: 'text' },
    { name: 'orcid', label: 'ORCID', type: 'text' },
    { name: 'githubUrl', label: 'GitHub', type: 'text' },
    { name: 'photo', label: '头像（须另行发布并授权）', type: 'upload', relationTo: 'media' },
    { name: 'order', label: '排序值', type: 'number', defaultValue: 100 },
    ...ownershipAndReviewFields(),
  ],
}
