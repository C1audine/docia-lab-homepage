import assert from 'node:assert/strict'
import test from 'node:test'
import {
  PUBLIC_SCHEMA_VERSION,
  createRevisionDto,
  createSiteEnvelope,
  emptyLegacySite,
  nextRevision,
  publicRevision,
} from '../../shared/public-contract.ts'

test('公开 revision 是稳定非负整数字符串', () => {
  assert.equal(publicRevision(0), '0')
  assert.equal(publicRevision('42'), '42')
  for (const invalid of [-1, 1.2, '01', 'abc', null]) {
    assert.throws(() => publicRevision(invalid as never))
  }
  assert.equal(nextRevision(41), 42)
  assert.throws(() => nextRevision(-1))
  assert.throws(() => nextRevision(Number.MAX_SAFE_INTEGER))
})

test('聚合 DTO 只包含 schemaVersion revision data', () => {
  const data = emptyLegacySite()
  const envelope = createSiteEnvelope(7, data)
  assert.deepEqual(Object.keys(envelope).sort(), ['data', 'revision', 'schemaVersion'])
  assert.equal(envelope.schemaVersion, PUBLIC_SCHEMA_VERSION)
  assert.equal(envelope.revision, '7')
  assert.deepEqual(createRevisionDto(7), { schemaVersion: 1, revision: '7' })
})
