import path from 'node:path'
import { withPayload } from '@payloadcms/next/withPayload'
import type { NextConfig } from 'next'

// The CMS lives inside the website repository and imports the top-level shared
// contract. Next must treat the repository (not just server/) as its workspace
// so those modules are compiled; execution-time dependencies still come from
// server/node_modules.
const repositoryRoot = path.resolve(import.meta.dirname, '..')

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  outputFileTracingRoot: repositoryRoot,
  turbopack: { root: repositoryRoot },
}

export default withPayload(nextConfig)
