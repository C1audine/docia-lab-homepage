import {targetId} from '../ui.ts';

export type PublicRecord = {id: string | number; legacyIndex?: number};

export const RECORD_KINDS = {
  people: 'person',
  alumni: 'alumni',
  publications: 'paper',
  news: 'news',
  honors: 'honor',
  gallery: 'gallery'
} as const;

export function encodeRouteSegment(value: string | number) {
  return encodeURIComponent(String(value));
}

export function decodeRouteSegment(value: string | undefined) {
  const raw = String(value || '');
  try {
    return decodeURIComponent(raw);
  } catch {
    // 遇到旧书签里的非法百分号编码时保留原值，让页面仍可正常打开。
    return raw;
  }
}

export function routeHref(page: string, target?: string) {
  return `#/${encodeRouteSegment(page)}${target ? `/${encodeRouteSegment(target)}` : ''}`;
}

export function recordTarget(kind: string, record: PublicRecord) {
  const id = record && (typeof record.id === 'string' || typeof record.id === 'number')
    ? String(record.id).trim()
    : '';
  if (!id) throw new TypeError(`A ${kind} record requires a stable id.`);
  return targetId(kind, id);
}

export function recordHref(page: string, kind: string, record: PublicRecord) {
  return routeHref(page, recordTarget(kind, record));
}

// 优先解析稳定 ID。旧的数组下标地址仅在有显式迁移索引或顺序确定的静态快照里生效，
// 避免 CMS 内容重新排序后定位到另一条记录。
export function resolveRecordTarget(items: PublicRecord[], kind: string, requestedTarget: string, {allowIndexAlias = false} = {}) {
  const records = Array.isArray(items) ? items : [];
  const requested = decodeRouteSegment(requestedTarget);
  if (!requested) return '';

  for (const record of records) {
    if (record && record.id != null && recordTarget(kind, record) === requested) return requested;
  }

  const explicit = records.find(record => typeof record?.legacyIndex === 'number' && Number.isInteger(record.legacyIndex)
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
