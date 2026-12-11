import {replacePublicSite} from './content-store.ts';
import type {SiteContent} from './page-content.tsx';

declare global {
  var __DOCIA_CONTENT_API__: string | undefined;
}

export const PUBLIC_SCHEMA_VERSION = 1;
const PUBLIC_ARRAYS = ['people', 'alumni', 'publications', 'research', 'news', 'honors', 'gallery'];
type RevisionEnvelope = {schemaVersion: typeof PUBLIC_SCHEMA_VERSION; revision: string};
export type PublicSiteEnvelope = RevisionEnvelope & {data: SiteContent};
type FetchOptions = {fetchImpl?: typeof fetch};
type StaticLoader = () => Promise<{site?: SiteContent}>;

export class ContentLoadError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(message: string, {code = 'content_load_failed', cause, status = 0}: {
    code?: string; cause?: unknown; status?: number;
  } = {}) {
    super(message, {cause});
    this.name = 'ContentLoadError';
    this.code = code;
    this.status = status;
  }
}

export function normalizePublicApiBase(value: unknown) {
  return String(value || '').trim().replace(/\/+$/, '');
}

// 在页面和搜索索引使用数据之前，校验契约版本、必需字段和稳定 ID。
// 同一集合出现重复 ID 时拒绝整份快照，避免深链接和 React 列表指向错误记录。
function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

export function parsePublicSiteEnvelope(payload: unknown): PublicSiteEnvelope {
  if (!isRecord(payload)) {
    throw new ContentLoadError('Public API returned a non-object response.', {code: 'invalid_content_response'});
  }
  if (payload.schemaVersion !== PUBLIC_SCHEMA_VERSION) {
    throw new ContentLoadError(`Unsupported public schema version: ${String(payload.schemaVersion)}`, {code: 'unsupported_schema'});
  }
  if ((typeof payload.revision !== 'string' && typeof payload.revision !== 'number') || String(payload.revision).length === 0) {
    throw new ContentLoadError('Public API response is missing a content revision.', {code: 'invalid_content_response'});
  }
  const data = payload.data;
  if (!isRecord(data)) {
    throw new ContentLoadError('Public API response is missing site data.', {code: 'invalid_content_response'});
  }
  for (const key of PUBLIC_ARRAYS) {
    if (!Array.isArray(data[key])) {
      throw new ContentLoadError(`Public site field ${key} must be an array.`, {code: 'invalid_content_response'});
    }
  }
  for (const key of ['navigation']) {
    if (!Array.isArray(data[key])) {
      throw new ContentLoadError(`Public site field ${key} must be an array.`, {code: 'invalid_content_response'});
    }
  }
  for (const key of ['name', 'university', 'palette', 'pages', 'media', 'hero', 'contact', 'experiment', 'home']) {
    if (!data[key] || typeof data[key] !== 'object' || Array.isArray(data[key])) {
      throw new ContentLoadError(`Public site field ${key} must be an object.`, {code: 'invalid_content_response'});
    }
  }
  if (typeof data.brand !== 'string' || !data.brand || typeof data.url !== 'string') {
    throw new ContentLoadError('Public site identity fields are missing.', {code: 'invalid_content_response'});
  }
  for (const key of PUBLIC_ARRAYS) {
    const ids = new Set();
    for (const record of data[key] as unknown[]) {
      const id = isRecord(record) && (typeof record.id === 'string' || typeof record.id === 'number')
        ? String(record.id).trim()
        : '';
      if (!id || ids.has(id)) {
        throw new ContentLoadError(`Public ${key} records require unique stable ids.`, {code: 'invalid_content_response'});
      }
      ids.add(id);
    }
  }
  return {schemaVersion: PUBLIC_SCHEMA_VERSION, revision: String(payload.revision), data: data as SiteContent};
}

export async function fetchPublicSite(apiBase: string, {fetchImpl = globalThis.fetch}: FetchOptions = {}) {
  const base = normalizePublicApiBase(apiBase);
  if (!base) throw new ContentLoadError('Public API URL is not configured.', {code: 'missing_api_url'});
  if (typeof fetchImpl !== 'function') throw new ContentLoadError('Fetch is unavailable.', {code: 'fetch_unavailable'});
  let response;
  try {
    response = await fetchImpl(`${base}/site`, {
      method: 'GET',
      headers: {Accept: 'application/json'},
      cache: 'no-cache',
      credentials: 'same-origin',
      redirect: 'error'
    });
  } catch (cause) {
    throw new ContentLoadError('Unable to reach the public content API.', {code: 'content_api_unavailable', cause});
  }
  if (!response.ok) {
    throw new ContentLoadError(`Public content API returned HTTP ${response.status}.`, {
      code: 'content_api_http_error', status: response.status
    });
  }
  let payload;
  try {
    payload = await response.json();
  } catch (cause) {
    throw new ContentLoadError('Public content API returned invalid JSON.', {code: 'invalid_content_response', cause});
  }
  return parsePublicSiteEnvelope(payload);
}

export function parsePublicRevisionEnvelope(payload: unknown): RevisionEnvelope {
  if (!isRecord(payload)
    || payload.schemaVersion !== PUBLIC_SCHEMA_VERSION
    || (typeof payload.revision !== 'string' && typeof payload.revision !== 'number')
    || !String(payload.revision).trim()) {
    throw new ContentLoadError('Public revision response is invalid.', {code: 'invalid_revision_response'});
  }
  return {schemaVersion: PUBLIC_SCHEMA_VERSION, revision: String(payload.revision)};
}

export async function fetchPublicRevision(apiBase: string, {fetchImpl = globalThis.fetch}: FetchOptions = {}) {
  const base = normalizePublicApiBase(apiBase);
  if (!base) throw new ContentLoadError('Public API URL is not configured.', {code: 'missing_api_url'});
  if (typeof fetchImpl !== 'function') throw new ContentLoadError('Fetch is unavailable.', {code: 'fetch_unavailable'});
  let response;
  try {
    response = await fetchImpl(`${base}/revision`, {
      method: 'GET',
      headers: {Accept: 'application/json'},
      cache: 'no-cache',
      credentials: 'same-origin',
      redirect: 'error'
    });
  } catch (cause) {
    throw new ContentLoadError('Unable to check the public content revision.', {code: 'content_api_unavailable', cause});
  }
  if (!response.ok) {
    throw new ContentLoadError(`Public revision API returned HTTP ${response.status}.`, {
      code: 'content_api_http_error', status: response.status
    });
  }
  try {
    return parsePublicRevisionEnvelope(await response.json());
  } catch (cause) {
    if (cause instanceof ContentLoadError) throw cause;
    throw new ContentLoadError('Public revision API returned invalid JSON.', {code: 'invalid_revision_response', cause});
  }
}

const defaultStaticLoader: StaticLoader = () => import(/* @vite-ignore */ new URL('./site.config.js', document.baseURI).href);

// 动态模式始终以公开 API 为准。离线或接口故障交给页面提示，
// 只有显式使用静态模式时才按 URL 加载构建生成的本地内容。
export async function bootstrapContent({
  apiUrl = globalThis.__DOCIA_CONTENT_API__ || '',
  fetchImpl = globalThis.fetch,
  staticLoader = defaultStaticLoader
}: FetchOptions & {apiUrl?: string; staticLoader?: StaticLoader} = {}): Promise<PublicSiteEnvelope & {
  source: 'api' | 'static'; apiUrl: string;
}> {
  const base = normalizePublicApiBase(apiUrl);
  if (base) {
    const snapshot = await fetchPublicSite(base, {fetchImpl});
    replacePublicSite(snapshot.data, snapshot.revision);
    return {...snapshot, source: 'api', apiUrl: base};
  }
  const module = await staticLoader();
  if (!module || !module.site) {
    throw new ContentLoadError('Static content module did not export site data.', {code: 'invalid_static_content'});
  }
  replacePublicSite(module.site, 'static');
  return {schemaVersion: PUBLIC_SCHEMA_VERSION, revision: 'static', data: module.site, source: 'static', apiUrl: ''};
}
