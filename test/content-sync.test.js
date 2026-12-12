import test from 'node:test';
import assert from 'node:assert/strict';
import {createContentSync} from '../src/data/content-sync.ts';
import {replacePublicSite} from '../src/data/content-store.ts';

function siteFixture(brand) {
  return {
    brand,
    url: 'https://docia.org',
    name: {en: brand},
    university: {en: 'ShanghaiTech University'},
    palette: {},
    navigation: [],
    pages: {},
    media: {},
    hero: {lines: {en: []}},
    research: [],
    publications: [],
    people: [],
    alumni: [],
    gallery: [],
    news: [],
    honors: [],
    contact: {},
    experiment: {},
    home: {}
  };
}

function response(body, status = 200) {
  return {ok: status >= 200 && status < 300, status, async json() { return body; }};
}

test('revision 未变化时不重新下载聚合快照', async () => {
  replacePublicSite(siteFixture('One'), '1');
  const calls = [];
  const sync = createContentSync({
    apiUrl: '/api/v1/public',
    autoStart: false,
    fetchImpl: async url => {
      calls.push(url);
      return response({schemaVersion: 1, revision: '1'});
    }
  });
  const result = await sync.checkNow();
  assert.equal(result.status, 'unchanged');
  assert.deepEqual(calls, ['/api/v1/public/revision']);
  sync.stop();
});

test('revision 变化时下载完整快照并以同一 revision 更新 store', async () => {
  replacePublicSite(siteFixture('Old'), '1');
  let remote = '1';
  const updates = [];
  const sync = createContentSync({
    apiUrl: '/api/v1/public/',
    autoStart: false,
    onUpdate: snapshot => updates.push(snapshot.revision),
    fetchImpl: async url => {
      if (url.endsWith('/revision')) return response({schemaVersion: 1, revision: remote});
      return response({schemaVersion: 1, revision: '2', data: siteFixture('New')});
    }
  });
  remote = '2';
  const result = await sync.checkNow();
  assert.equal(result.status, 'updated');
  assert.equal(result.previousRevision, '1');
  assert.deepEqual(updates, ['2']);
  const store = await import('../src/data/content-store.ts');
  assert.equal(store.site.brand, 'New');
  assert.equal(store.contentRevision, '2');
  sync.stop();
});

test('刷新失败保留最后一个成功快照并暴露失败阶段', async () => {
  replacePublicSite(siteFixture('Last good'), '2');
  let failure = null;
  const sync = createContentSync({
    apiUrl: '/api/v1/public',
    autoStart: false,
    onError: error => { failure = error; },
    fetchImpl: async url => {
      if (url.endsWith('/revision')) return response({schemaVersion: 1, revision: '3'});
      throw new Error('network down');
    }
  });
  const result = await sync.checkNow();
  assert.equal(result.status, 'error');
  assert.equal(result.phase, 'site');
  assert.ok(failure);
  const store = await import('../src/data/content-store.ts');
  assert.equal(store.site.brand, 'Last good');
  assert.equal(store.contentRevision, '2');
  sync.stop();
});

test('定时检查、focus 与可见性监听可停止且不并发请求', async () => {
  replacePublicSite(siteFixture('Live'), '1');
  const listeners = {window: {}, document: {}};
  let tick = null;
  let cleared = null;
  let resolves = 0;
  const pending = [];
  const sync = createContentSync({
    apiUrl: '/api/v1/public',
    autoStart: true,
    intervalMs: 60000,
    windowRef: {addEventListener: (name, fn) => { listeners.window[name] = fn; }, removeEventListener: (name) => { delete listeners.window[name]; }},
    documentRef: {
      visibilityState: 'visible',
      addEventListener: (name, fn) => { listeners.document[name] = fn; },
      removeEventListener: (name) => { delete listeners.document[name]; }
    },
    setIntervalRef: (callback, delay) => { tick = callback; assert.equal(delay, 60000); return 7; },
    clearIntervalRef: id => { cleared = id; },
    fetchImpl: () => new Promise(resolve => {
      resolves += 1;
      pending.push(() => resolve(response({schemaVersion: 1, revision: '1'})));
    })
  });
  tick();
  tick();
  assert.equal(resolves, 1, 'in-flight checks are deduplicated');
  pending.shift()();
  await new Promise(resolve => setImmediate(resolve));
  listeners.window.focus();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(resolves, 2);
  pending.shift()();
  await new Promise(resolve => setImmediate(resolve));
  listeners.document.visibilitychange();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(resolves, 3);
  pending.forEach(resolve => resolve());
  await new Promise(resolve => setImmediate(resolve));
  sync.stop();
  assert.equal(cleared, 7);
  assert.deepEqual(listeners.window, {});
  assert.deepEqual(listeners.document, {});
});
