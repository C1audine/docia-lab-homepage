import assert from 'node:assert/strict'
import test from 'node:test'
import {
  PublicRequestError,
  assertNoPublicQuery,
  isNotModified,
  publicError,
  publicEtag,
} from '../src/services/public-http.ts'
import { authorizedMedia, mediaFilePath } from '../src/services/public-media.ts'

test('公开 GET 拒绝 draft/depth 等所有查询参数', () => {
  assert.doesNotThrow(() => assertNoPublicQuery(new Request('http://localhost/api/v1/public/site')))
  for (const query of ['?draft=true', '?depth=5', '?lang=zh', '?a=1']) {
    assert.throws(
      () => assertNoPublicQuery(new Request(`http://localhost/api/v1/public/site${query}`)),
      (error: unknown) => error instanceof PublicRequestError && error.status === 400,
    )
  }
})

test('ETag 由 revision 决定且支持条件请求', () => {
  const etag = publicEtag('42')
  assert.equal(etag, '"docia-42"')
  assert.equal(isNotModified(new Request('http://localhost', {
    headers: { 'if-none-match': etag },
  }), etag), true)
  assert.equal(isNotModified(new Request('http://localhost', {
    headers: { 'if-none-match': '"docia-41"' },
  }), etag), false)
})

test('公开错误不泄漏堆栈并可区分请求错误与内部不可用', async () => {
  const bad = publicError(new PublicRequestError(400, 'BAD', 'bad request'))
  assert.equal(bad.status, 400)
  assert.deepEqual(await bad.json(), { error: { code: 'BAD', message: 'bad request' } })
  const internal = publicError(new Error('database password leaked'))
  assert.equal(internal.status, 503)
  assert.equal(JSON.stringify(await internal.json()).includes('password'), false)
})

test('媒体只能访问公开白名单且路径不能穿越', () => {
  const snapshot = {
    schemaVersion: 1 as const,
    revision: '1',
    site: {},
    bibtex: {},
    media: { 1: { filename: 'ok.webp', mimeType: 'image/webp' } },
  } as never
  assert.deepEqual(authorizedMedia(snapshot, '1'), { filename: 'ok.webp', mimeType: 'image/webp' })
  assert.throws(() => authorizedMedia(snapshot, '999'))
  assert.equal(mediaFilePath('/srv/media', 'ok.webp'), '/srv/media/ok.webp')
  for (const bad of ['../secret', 'sub/ok.webp', '.hidden', '..', '/etc/passwd']) {
    assert.throws(() => mediaFilePath('/srv/media', bad))
  }
})
