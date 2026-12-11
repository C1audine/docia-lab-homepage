import { APIError, type CollectionConfig } from 'payload'
import { isAdmin, isAdminField, isSelfOrAdmin } from '../access/roles.ts'

export const Users: CollectionConfig = {
  slug: 'users',
  labels: { singular: '账号', plural: '账号与权限' },
  auth: {
    tokenExpiration: 7200,
    maxLoginAttempts: 5,
    lockTime: 10 * 60 * 1000,
    cookies: {
      sameSite: 'Lax',
      // Secure cookies are rejected by browsers on non-https origins, so the
      // flag follows the protocol of PUBLIC_SERVER_URL (the origin visitors
      // actually use) instead of NODE_ENV. With https:// the cookie is always
      // Secure; plain http staging keeps login functional.
      secure: (process.env.PUBLIC_SERVER_URL || 'http://localhost:3000').startsWith('https://'),
    },
  },
  admin: {
    useAsTitle: 'displayName',
    group: '系统管理',
    description: '账号与公开人员档案分离。只有管理员可以修改角色、启用状态或关联人员。',
  },
  access: {
    read: isSelfOrAdmin,
    create: isAdmin,
    update: isSelfOrAdmin,
    delete: isAdmin,
    unlock: isAdmin,
  },
  hooks: {
    beforeLogin: [
      ({ user }) => {
        if (user.active === false) throw new APIError('账号已停用。', 403)
      },
    ],
  },
  fields: [
    { name: 'displayName', label: '显示名称', type: 'text', required: true },
    {
      name: 'role',
      label: '角色',
      type: 'select',
      required: true,
      defaultValue: 'editor',
      options: [
        { label: '编辑者（草稿与提交）', value: 'editor' },
        { label: '发布者（审核、发布与撤回）', value: 'publisher' },
        { label: '系统管理员', value: 'admin' },
      ],
      access: { update: isAdminField },
    },
    {
      name: 'active',
      label: '启用账号',
      type: 'checkbox',
      defaultValue: true,
      access: { update: isAdminField },
    },
    {
      name: 'linkedPerson',
      label: '关联人员档案（不影响权限）',
      type: 'relationship',
      relationTo: 'people',
      access: { update: isAdminField },
    },
  ],
}
