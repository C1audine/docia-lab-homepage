// The public site has one mutable content reference. ES-module live bindings let
// rendering, search and experiments consume the same successfully loaded snapshot.
export let site = null;
export let contentRevision = '';

export function replacePublicSite(nextSite, revision = '') {
  if (!nextSite || typeof nextSite !== 'object' || Array.isArray(nextSite)) {
    throw new TypeError('Public site data must be an object.');
  }
  site = nextSite;
  contentRevision = String(revision || '');
}
