import assert from 'node:assert/strict'
import test from 'node:test'
import {
  WorkflowError,
  assertTransition,
  assertVersionBinding,
  canPublish,
  canSubmit,
  isActiveStaff,
  isNewsPublicAt,
} from '../../shared/workflow.ts'

test('角色与启用状态决定发布权限', () => {
  assert.equal(canPublish({ id: 1, role: 'publisher', active: true }), true)
  assert.equal(canPublish({ id: 1, role: 'admin', active: true }), true)
  assert.equal(canPublish({ id: 1, role: 'editor', active: true }), false)
  assert.equal(canPublish({ id: 1, role: 'publisher', active: false }), false)
  assert.equal(isActiveStaff({ id: 1, role: 'editor' }), true)
  assert.equal(isActiveStaff({ id: 1, role: 'visitor' }), false)
  assert.equal(canSubmit({ id: 7, role: 'editor' }, 7), true)
  assert.equal(canSubmit({ id: 7, role: 'editor' }, 8), false)
})

test('审核状态机拒绝跳步和无依据撤回', () => {
  assert.doesNotThrow(() => assertTransition('submit', 'draft'))
  assert.doesNotThrow(() => assertTransition('publish', 'inReview'))
  assert.doesNotThrow(() => assertTransition('withdraw', 'published'))
  assert.throws(() => assertTransition('publish', 'draft'), WorkflowError)
  assert.throws(() => assertTransition('withdraw', 'inReview'), WorkflowError)
  assert.throws(() => assertTransition('submit', 'published'), WorkflowError)
})

test('审核绑定精确版本并拒绝过期版本', () => {
  assert.doesNotThrow(() => assertVersionBinding({
    requestedVersionId: 'v2',
    actualVersionId: 'v2',
    latestVersionId: 'v2',
    actualParentId: 'doc1',
    expectedParentId: 'doc1',
  }))
  assert.throws(() => assertVersionBinding({
    requestedVersionId: 'v1', actualVersionId: 'v2',
  }), WorkflowError)
  assert.throws(() => assertVersionBinding({
    requestedVersionId: 'v2', actualVersionId: 'v2', latestVersionId: 'v3',
  }), WorkflowError)
  assert.throws(() => assertVersionBinding({
    requestedVersionId: 'v2', actualVersionId: 'v2', actualParentId: 'docA', expectedParentId: 'docB',
  }), WorkflowError)
})

test('未来事件日期和未来 publishAt 不公开', () => {
  const now = new Date('2026-12-04T12:00:00.000Z')
  assert.equal(isNewsPublicAt({ eventDate: '2026-12-04' }, now), true)
  assert.equal(isNewsPublicAt({ eventDate: '2026-12-05' }, now), false)
  assert.equal(isNewsPublicAt({ eventDate: '2026-12-04', publishAt: '2026-12-05T00:00:00Z' }, now), false)
  assert.equal(isNewsPublicAt({ eventDate: 'not-a-date' }, now), false)
})
