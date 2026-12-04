import {contentRevision, replacePublicSite} from './content-store.js';

export const PUBLIC_SCHEMA_VERSION = 1;
const PUBLIC_ARRAYS = ['people', 'alumni', 'publications', 'research', 'news', 'honors', 'gallery'];

export class ContentLoadError extends Error {
  constructor(message, {code = 'content_load_failed', cause, status = 0} = {}) {
    super(message, {cause});
    this.name = 'ContentLoadError';
    this.code = code;
    this.status = status;
  }
}

export function normalizePublicApiBase(value) {
  return String(value || '').trim().replace(/\/+$/, '');
}

// Validate the contract boundary before any page, search index or experiment can
// observe the data. This is intentionally not a passthrough for CMS responses.
export function parsePublicSiteEnvelope(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ContentLoadError('Public API returned a non-object response.', {code: 'invalid_content_response'});
  }
  if (payload.schemaVersion !== PUBLIC_SCHEMA_VERSION) {
    throw new ContentLoadError(`Unsupported public schema version: ${String(payload.schemaVersion)}`, {code: 'unsupported_schema'});
  }
  if ((typeof payload.revision !== 'string' && typeof payload.revision !== 'number') || String(payload.revision).length === 0) {
    throw new ContentLoadError('Public API response is missing a content revision.', {code: 'invalid_content_response'});
  }
  const data = payload.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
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
    for (const record of data[key]) {
      const id = record && (typeof record.id === 'string' || typeof record.id === 'number')
        ? String(record.id).trim()
        : '';
      if (!id || ids.has(id)) {
        throw new ContentLoadError(`Public ${key} records require unique stable ids.`, {code: 'invalid_content_response'});
      }
      ids.add(id);
    }
  }
  return {schemaVersion: PUBLIC_SCHEMA_VERSION, revision: String(payload.revision), data};
}

export async function fetchPublicSite(apiBase, {fetchImpl = globalThis.fetch} = {}) {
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

export function parsePublicRevisionEnvelope(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)
    || payload.schemaVersion !== PUBLIC_SCHEMA_VERSION
    || (typeof payload.revision !== 'string' && typeof payload.revision !== 'number')
    || !String(payload.revision).trim()) {
    throw new ContentLoadError('Public revision response is invalid.', {code: 'invalid_revision_response'});
  }
  return {schemaVersion: PUBLIC_SCHEMA_VERSION, revision: String(payload.revision)};
}

export async function fetchPublicRevision(apiBase, {fetchImpl = globalThis.fetch} = {}) {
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

const defaultStaticLoader = () => import('../site.config.js');

// Phase 0 keeps the existing static site as the explicit default. Configuring an
// API opts into dynamic mode; in that mode failures never fall back to dist data.
export async function bootstrapContent({
  apiUrl = globalThis.__DOCIA_CONTENT_API__ || '',
  fetchImpl = globalThis.fetch,
  staticLoader = defaultStaticLoader
} = {}) {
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
