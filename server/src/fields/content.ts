import type { Field } from 'payload'

export function bilingualText(
  name: string,
  label: string,
  options: { long?: boolean; required?: boolean } = {},
): Field {
  const en: Field = options.long
    ? { name: 'en', label: '英文', type: 'textarea', required: options.required !== false }
    : { name: 'en', label: '英文', type: 'text', required: options.required !== false }
  const zh: Field = options.long
    ? { name: 'zh', label: '中文（留空时回退英文）', type: 'textarea' }
    : { name: 'zh', label: '中文（留空时回退英文）', type: 'text' }
  return {
    name,
    label,
    type: 'group',
    required: options.required !== false,
    fields: [en, zh],
  }
}

export function ownershipAndReviewFields(): Field[] {
  return [
    {
      name: 'createdBy',
      label: '创建人',
      type: 'relationship',
      relationTo: 'users',
      admin: { readOnly: true, position: 'sidebar' },
    },
    {
      name: 'review',
      label: '审核状态（由工作流写入）',
      type: 'group',
      admin: { position: 'sidebar' },
      fields: [
        {
          name: 'state',
          label: '状态',
          type: 'select',
          required: true,
          defaultValue: 'draft',
          options: [
            { label: '草稿', value: 'draft' },
            { label: '待审核', value: 'inReview' },
            { label: '已发布', value: 'published' },
            { label: '已撤回', value: 'withdrawn' },
          ],
          admin: { readOnly: true },
        },
        { name: 'submittedVersionId', label: '提交版本 ID', type: 'text', admin: { readOnly: true } },
        { name: 'contentHash', label: '提交内容指纹', type: 'text', admin: { readOnly: true } },
        {
          name: 'submittedBy',
          label: '提交人',
          type: 'relationship',
          relationTo: 'users',
          admin: { readOnly: true },
        },
        { name: 'submittedAt', label: '提交时间', type: 'date', admin: { readOnly: true } },
        {
          name: 'publishedBy',
          label: '发布人',
          type: 'relationship',
          relationTo: 'users',
          admin: { readOnly: true },
        },
        { name: 'publishedAt', label: '发布时间', type: 'date', admin: { readOnly: true } },
      ],
    },
  ]
}
