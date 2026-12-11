import {contentRevision, replacePublicSite} from './content-store.ts';
import {fetchPublicRevision, fetchPublicSite, normalizePublicApiBase, type PublicSiteEnvelope} from './content-client.ts';

type Timer = ReturnType<typeof globalThis.setInterval>;
type Updated = {
  status: 'updated';
  revision: string;
  previousRevision: string;
  data: PublicSiteEnvelope['data'];
};
type Result = Updated | {status: 'unchanged' | 'stopped' | 'disabled' | 'hidden'; revision: string};
type Failure = {status: 'error'; revision: string; phase: 'revision' | 'site'; error: unknown};

type SyncOptions = {
  apiUrl?: string;
  fetchImpl?: typeof fetch;
  intervalMs?: number;
  windowRef?: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  documentRef?: Pick<Document, 'addEventListener' | 'removeEventListener' | 'visibilityState'>;
  setIntervalRef?: (callback: () => void, delay: number) => Timer;
  clearIntervalRef?: (timer: Timer) => void;
  onUpdate?: (snapshot: PublicSiteEnvelope, previousRevision: string) => void;
  onError?: (error: unknown, result: Failure) => void;
  onSuccess?: (result: Result) => void;
  autoStart?: boolean;
};

// 轮询只查公开版本号，发现版本不同才下载整站快照。网络或数据校验失败时保留上一次成功结果。
export function createContentSync({
  apiUrl = '',
  fetchImpl = globalThis.fetch,
  intervalMs = 60_000,
  windowRef = globalThis.window,
  documentRef = globalThis.document,
  setIntervalRef = (callback, delay) => globalThis.setInterval(callback, delay),
  clearIntervalRef = timer => globalThis.clearInterval(timer),
  onUpdate = () => {},
  onError = () => {},
  onSuccess = () => {},
  autoStart = true
}: SyncOptions = {}) {
  const base = normalizePublicApiBase(apiUrl);
  let stopped = false;
  let inFlight: Promise<Result | Failure> | null = null;
  let timer: Timer | null = null;
  const visible = () => !documentRef?.visibilityState || documentRef.visibilityState === 'visible';

  async function performCheck(): Promise<Result | Failure> {
    let phase: Failure['phase'] = 'revision';
    let snapshot: PublicSiteEnvelope | null = null;
    try {
      const remote = await fetchPublicRevision(base, {fetchImpl});
      if (remote.revision !== contentRevision) {
        phase = 'site';
        snapshot = await fetchPublicSite(base, {fetchImpl});
      }
    } catch (error) {
      const failure: Failure = {status: 'error', revision: contentRevision, phase, error};
      onError(error, failure);
      return failure;
    }
    if (snapshot && snapshot.revision !== contentRevision) {
      const previousRevision = contentRevision;
      replacePublicSite(snapshot.data, snapshot.revision);
      const result: Updated = {status: 'updated', revision: snapshot.revision, previousRevision, data: snapshot.data};
      onUpdate(snapshot, previousRevision);
      onSuccess(result);
      return result;
    }
    const result: Result = {status: 'unchanged', revision: contentRevision};
    onSuccess(result);
    return result;
  }

  async function checkNow({ignoreVisibility = false} = {}): Promise<Result | Failure> {
    if (stopped) return {status: 'stopped', revision: contentRevision};
    if (!base) return {status: 'disabled', revision: contentRevision};
    if (!ignoreVisibility && !visible()) return {status: 'hidden', revision: contentRevision};
    // 聚焦、页面转为可见与定时器可能在同一时间触发，合并成一次请求。
    if (inFlight) return inFlight;
    const promise = performCheck();
    inFlight = promise;
    try {
      return await promise;
    } finally {
      if (inFlight === promise) inFlight = null;
    }
  }

  const tick = () => { void checkNow(); };
  const focus = () => { void checkNow({ignoreVisibility: true}); };
  const visibilityChanged = () => { if (visible()) tick(); };

  if (base && autoStart) {
    timer = setIntervalRef(tick, intervalMs);
    windowRef?.addEventListener('focus', focus);
    documentRef?.addEventListener('visibilitychange', visibilityChanged);
  }

  return {
    checkNow,
    stop() {
      if (stopped) return;
      stopped = true;
      if (timer != null) clearIntervalRef(timer);
      timer = null;
      windowRef?.removeEventListener('focus', focus);
      documentRef?.removeEventListener('visibilitychange', visibilityChanged);
    }
  };
}
