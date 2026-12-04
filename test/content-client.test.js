import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ContentLoadError,
  bootstrapContent,
  normalizePublicApiBase,
  parsePublicSiteEnvelope
} from '../src/data/content-client.js';
import {contentRevision, site} from '../src/data/content-store.js';

function siteFixture() {
  return {
    brand: 'DOCIA Lab',
    url: 'https://docia.org',
    name: {en: 'DOCIA Lab'},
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

function envelope() {
  return {schemaVersion: 1, revision: '42', data: siteFixture()};
}

function response(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    async json() { return body; }
  };
}

test('规范化 Public API 根地址', () => {
  assert.equal(normalizePublicApiBase(' /api/v1/public/// '), '/api/v1/public');
  assert.equal(normalizePublicApiBase('  '), '');
});

test('公开聚合契约保留 schemaVersion、revision 和兼容 site 数据', () => {
  const parsed = parsePublicSiteEnvelope(envelope());
  assert.equal(parsed.schemaVersion, 1);
  assert.equal(parsed.revision, '42');
  assert.deepEqual(parsed.data, siteFixture());
});

test('缺少数组、错误 schema 或无 revision 的响应被拒绝', () => {
  for (const payload of [
    {...envelope(), schemaVersion: 2},
    {...envelope(), revision: ''},
    {...envelope(), data: {...siteFixture(), people: null}},
    {...envelope(), data: {...siteFixture(), home: null}},
    {...envelope(), data: {...siteFixture(), media: null}},
    {...envelope(), data: {...siteFixture(), experiment: undefined}},
    null
  ]) {
    assert.throws(() => parsePublicSiteEnvelope(payload), ContentLoadError);
  }
});

test('显式动态模式从 Public API 安装同一快照', async () => {
  let requested;
  const result = await bootstrapContent({
    apiUrl: '/api/v1/public',
    fetchImpl: async (url, options) => {
      requested = {url, options};
      return response(envelope());
    }
  });
  assert.equal(requested.url, '/api/v1/public/site');
  assert.equal(requested.options.cache, 'no-cache');
  assert.equal(requested.options.credentials, 'same-origin');
  assert.equal(result.source, 'api');
  assert.equal(site.brand, 'DOCIA Lab');
  assert.equal(contentRevision, '42');
});

test('API 失败时不允许静默回退到静态内容', async () => {
  let staticCalled = false;
  await assert.rejects(
    bootstrapContent({
      apiUrl: '/api/v1/public',
      fetchImpl: async () => response({}, 503),
      staticLoader: async () => {
        staticCalled = true;
        return {site: siteFixture()};
      }
    }),
    error => error instanceof ContentLoadError && error.code === 'content_api_http_error' && error.status === 503
  );
  assert.equal(staticCalled, false);
});

test('无效 JSON 和网络错误提供稳定错误代码', async () => {
  await assert.rejects(
    bootstrapContent({apiUrl: '/api/v1/public', fetchImpl: async () => { throw new Error('offline'); }}),
    error => error.code === 'content_api_unavailable'
  );
  await assert.rejects(
    bootstrapContent({apiUrl: '/api/v1/public', fetchImpl: async () => ({
      ok: true,
      status: 200,
      async json() { throw new SyntaxError('bad json'); }
    })}),
    error => error.code === 'invalid_content_response'
  );
});

test('Phase 0 未配置 API 时显式使用现有静态构建', async () => {
  const fixture = siteFixture();
  fixture.brand = 'Static DOCIA';
  const result = await bootstrapContent({
    apiUrl: '',
    staticLoader: async () => ({site: fixture}),
    fetchImpl: async () => { throw new Error('API must not be called'); }
  });
  assert.equal(result.source, 'static');
  assert.equal(site.brand, 'Static DOCIA');
  assert.equal(contentRevision, 'static');
});
