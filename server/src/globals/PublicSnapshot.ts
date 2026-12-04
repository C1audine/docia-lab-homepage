import { APIError, type Access, type GlobalConfig } from 'payload'
import { canPublish } from '../../../shared/workflow.ts'
import { isAdmin } from '../access/roles.ts'
import { isSnapshotReader, isSnapshotWriter } from '../services/context.ts'

const snapshotRead: Access = ({ req }) => isAdmin({ req }) || isSnapshotReader(req)
const snapshotWrite: Access = ({ req }) => canPublish(req.user) && isSnapshotWriter(req)

export const PublicSnapshot: GlobalConfig = {
  slug: 'public-snapshot',
  label: '内部公开快照',
  admin: { hidden: true },
  access: { read: snapshotRead, update: snapshotWrite },
  hooks: {
    beforeOperation: [
      ({ operation, req }) => {
        if (operation === 'update' && !isSnapshotWriter(req)) {
          throw new APIError('公开快照只能由发布事务写入。', 403)
        }
      },
    ],
  },
  fields: [
    { name: 'schemaVersion', type: 'number', required: true, min: 1, max: 1, defaultValue: 1 },
    { name: 'revision', type: 'number', required: true, min: 0, defaultValue: 0 },
    { name: 'site', type: 'json', required: true },
    { name: 'media', label: '当前公开媒体白名单', type: 'json', required: true },
    { name: 'bibtex', label: '当前公开 BibTeX（按 citation key）', type: 'json', required: true },
  ],
}
