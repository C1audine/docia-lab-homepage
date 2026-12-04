import {targetId} from '../ui.js';

export const RECORD_KINDS = {
  people: 'person',
  alumni: 'alumni',
  publications: 'paper',
  news: 'news',
  honors: 'honor',
  gallery: 'gallery'
};

export function encodeRouteSegment(value) {
  return encodeURIComponent(String(value));
}

export function decodeRouteSegment(value) {
  const raw = String(value || '');
  try {
    return decodeURIComponent(raw);
  } catch {
    // A malformed old bookmark must not crash the whole router.
    return raw;
  }
}

export function routeHref(page, target) {
  return `#/${encodeRouteSegment(page)}${target ? `/${encodeRouteSegment(target)}` : ''}`;
}

export function recordTarget(kind, record) {
  const id = record && (typeof record.id === 'string' || typeof record.id === 'number')
    ? String(record.id).trim()
    : '';
  if (!id) throw new TypeError(`A ${kind} record requires a stable id.`);
  return targetId(kind, id);
}

export function recordHref(page, kind, record) {
  return routeHref(page, recordTarget(kind, record));
}

// Resolve new persistent targets first. Positional bookmarks are a compatibility
// path only: use an explicit migrated legacyIndex, or the deterministic static
// snapshot. Never guess an array position in a changing API snapshot.
export function resolveRecordTarget(items, kind, requestedTarget, {allowIndexAlias = false} = {}) {
  const records = Array.isArray(items) ? items : [];
  const requested = decodeRouteSegment(requestedTarget);
  if (!requested) return '';

  for (const record of records) {
    if (record && record.id != null && recordTarget(kind, record) === requested) return requested;
  }

  const explicit = records.find(record => Number.isInteger(record?.legacyIndex)
    && targetId(kind, record.legacyIndex) === requested);
  if (explicit) return recordTarget(kind, explicit);

  if (allowIndexAlias) {
    const match = requested.match(new RegExp(`^${kind}-(\\d+)$`));
    if (!match) return '';
    const index = Number(match[1]);
    const record = records[index];
    return record && record.id != null ? recordTarget(kind, record) : '';
  }
  return '';
}
