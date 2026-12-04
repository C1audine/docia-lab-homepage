import type { Payload } from 'payload'
import { getCms } from '../src/services/payload.ts'

// One-time local/staging bootstrap. The script never prints passwords and only
// accepts the disposable docia_poc database on local/Compose hosts.
const database = new URL(process.env.DATABASE_URL || '')
if (!['localhost', '127.0.0.1', 'postgres', 'db'].includes(database.hostname) || database.pathname !== '/docia_poc') {
  throw new Error('Bootstrap safety guard allows only the local docia_poc database')
}

const roles = [
  {
    role: 'editor',
    email: process.env.DOCIA_BOOTSTRAP_EDITOR_EMAIL,
    password: process.env.DOCIA_BOOTSTRAP_EDITOR_PASSWORD,
    displayName: '本地编辑者',
  },
  {
    role: 'publisher',
    email: process.env.DOCIA_BOOTSTRAP_PUBLISHER_EMAIL,
    password: process.env.DOCIA_BOOTSTRAP_PUBLISHER_PASSWORD,
    displayName: '本地发布者',
  },
  {
    role: 'admin',
    email: process.env.DOCIA_BOOTSTRAP_ADMIN_EMAIL,
    password: process.env.DOCIA_BOOTSTRAP_ADMIN_PASSWORD,
    displayName: '本地管理员',
  },
] as const

const configured = roles.filter((entry) => entry.email || entry.password)
if (!configured.length) throw new Error('No bootstrap users configured')
for (const entry of configured) {
  if (!entry.email || !entry.password || entry.password.length < 16) {
    throw new Error(`${entry.role}: email and a 16+ character password are required`)
  }
}

const payload = await getCms()
try {
  for (const entry of configured) {
    await ensureUser(payload, {
      role: entry.role,
      email: entry.email as string,
      password: entry.password as string,
      displayName: entry.displayName,
    })
  }
  console.log(`Bootstrap users ready: ${configured.map((entry) => entry.role).join(', ')}`)
} finally {
  await payload.db.destroy?.()
}

async function ensureUser(
  payload: Payload,
  input: { role: 'editor' | 'publisher' | 'admin'; email: string; password: string; displayName: string },
) {
  const found = await payload.find({
    collection: 'users',
    where: { email: { equals: input.email } },
    limit: 1,
    depth: 0,
    overrideAccess: true,
    user: null,
  })
  if (found.totalDocs) {
    const existing = found.docs[0]
    if (existing.role !== input.role || existing.active === false) {
      throw new Error(`Existing account ${input.email} has an unexpected role or is inactive`)
    }
    console.log(`User already exists: ${input.role}`)
    return existing
  }
  const created = await payload.create({
    collection: 'users',
    data: {
      email: input.email,
      password: input.password,
      displayName: input.displayName,
      role: input.role,
      active: true,
    },
    overrideAccess: true,
    user: null,
  })
  console.log(`User created: ${input.role}`)
  return created
}
