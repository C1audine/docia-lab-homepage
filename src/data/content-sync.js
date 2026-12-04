import {contentRevision, replacePublicSite} from './content-store.js';
import {
  fetchPublicRevision,
  fetchPublicSite,
  normalizePublicApiBase
} from './content-client.js';

// Coordinates revision checks without owning rendering. The caller decides how
// to apply an update (or defer it for an active experiment); this module never
// destroys the last good snapshot on a network or contract failure.
export function createContentSync({
  apiUrl,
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
} = {}) {
  const base = normalizePublicApiBase(apiUrl);
  let stopped = false;
  let inFlight = null;
  let timer = null;

  const visible = () => !documentRef || !documentRef.visibilityState || documentRef.visibilityState === 'visible';

  async function performCheck() {
    let phase = 'revision';
    let result;
    let snapshot = null;
    let previousRevision = contentRevision;
    try {
      const remote = await fetchPublicRevision(base, {fetchImpl});
      if (remote.revision === contentRevision) {
        result = {status: 'unchanged', revision: contentRevision};
      } else {
        phase = 'site';
        snapshot = await fetchPublicSite(base, {fetchImpl});
        if (snapshot.revision === contentRevision) {
          result = {status: 'unchanged', revision: contentRevision};
        } else {
          previousRevision = contentRevision;
          replacePublicSite(snapshot.data, snapshot.revision);
          result = {
            status: 'updated',
            revision: snapshot.revision,
            previousRevision,
            data: snapshot.data
          };
        }
      }
    } catch (error) {
      const failure = {status: 'error', revision: contentRevision, phase, error};
      onError(error, failure);
      return failure;
    }
    if (result.status === 'updated') onUpdate(snapshot, previousRevision);
    onSuccess(result);
    return result;
  }

  function checkNow({ignoreVisibility = false} = {}) {
    if (stopped) return Promise.resolve({status: 'stopped', revision: contentRevision});
    if (!base) return Promise.resolve({status: 'disabled', revision: contentRevision});
    if (!ignoreVisibility && !visible()) return Promise.resolve({status: 'hidden', revision: contentRevision});
    if (inFlight) return inFlight;
    const promise = performCheck();
    inFlight = promise;
    return promise.finally(() => {
      if (inFlight === promise) inFlight = null;
    });
  }

  const tick = () => { void checkNow(); };
  const focus = () => { void checkNow({ignoreVisibility: true}); };
  const visibilityChanged = () => { if (visible()) tick(); };

  if (base && autoStart && !stopped) {
    timer = setIntervalRef(tick, intervalMs);
    windowRef?.addEventListener?.('focus', focus);
    documentRef?.addEventListener?.('visibilitychange', visibilityChanged);
  }

  return {
    checkNow,
    stop() {
      if (stopped) return;
      stopped = true;
      if (timer != null) clearIntervalRef(timer);
      timer = null;
      windowRef?.removeEventListener?.('focus', focus);
      documentRef?.removeEventListener?.('visibilitychange', visibilityChanged);
    }
  };
}
