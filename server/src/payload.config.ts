import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { postgresAdapter } from '@payloadcms/db-postgres'
import { buildConfig } from 'payload'
import sharp from 'sharp'
import { ContentEvents } from './collections/ContentEvents.ts'
import { GalleryAlbums } from './collections/GalleryAlbums.ts'
import { Honors } from './collections/Honors.ts'
import { Media } from './collections/Media.ts'
import { News } from './collections/News.ts'
import { People } from './collections/People.ts'
import { Publications } from './collections/Publications.ts'
import { ResearchAreas } from './collections/ResearchAreas.ts'
import { Users } from './collections/Users.ts'
import { enableBulkPublish } from './endpoints/bulk-publish.ts'
import { workflowEndpoint } from './endpoints/workflow.ts'
import { HomeSettings } from './globals/HomeSettings.ts'
import { PublicSnapshot } from './globals/PublicSnapshot.ts'
import { Recruitment } from './globals/Recruitment.ts'
import { SiteSettings } from './globals/SiteSettings.ts'

const dirname = path.dirname(fileURLToPath(import.meta.url))
const secret = process.env.PAYLOAD_SECRET
if (!secret || secret.length < 32) throw new Error('PAYLOAD_SECRET must contain at least 32 characters')
if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required')

const serverUrl = process.env.PUBLIC_SERVER_URL || 'http://localhost:3000'

export default buildConfig({
  secret,
  admin: {
    user: 'users',
    meta: { titleSuffix: '- DOCIA 内容管理' },
  },
  serverURL: serverUrl,
  collections: [Users, People, Publications, ResearchAreas, News, Honors, GalleryAlbums, Media, ContentEvents],
  globals: [SiteSettings, HomeSettings, Recruitment, PublicSnapshot],
  endpoints: [workflowEndpoint],
  db: postgresAdapter({
    pool: { connectionString: process.env.DATABASE_URL },
    push: false,
    migrationDir: path.resolve(dirname, 'migrations'),
  }),
  sharp,
  typescript: { outputFile: path.resolve(dirname, 'generated/payload-types.ts') },
  graphQL: { disable: true },
  upload: { limits: { fileSize: 10 * 1024 * 1024 } },
}).then(enableBulkPublish)
