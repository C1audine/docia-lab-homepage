import test from 'node:test';
import assert from 'node:assert/strict';
import {
  decodeRouteSegment,
  encodeRouteSegment,
  recordHref,
  recordTarget,
  resolveRecordTarget,
  routeHref
} from '../src/data/record-links.js';

test('持久 ID 路由会安全编码并稳定解码', () => {
  assert.equal(encodeRouteSegment('a/b & c'), 'a%2Fb%20%26%20c');
  assert.equal(decodeRouteSegment('a%2Fb%20%26%20c'), 'a/b & c');
  assert.equal(decodeRouteSegment('%E0%A4%A'), '%E0%A4%A');
  assert.equal(routeHref('research', 'multi-agent-control'), '#/research/multi-agent-control');
  assert.equal(recordHref('people', 'person', {id: 'jie-lu'}), '#/people/person-jie-lu');
  assert.equal(recordTarget('gallery', {id: '2024/trip'}), 'gallery-2024/trip');
});

test('没有持久 ID 的记录必须显式失败', () => {
  assert.throws(() => recordTarget('person', {name: 'No stable id'}), TypeError);
});

test('静态旧数组链接可映射到稳定 ID，动态快照不做位置猜测', () => {
  const people = [{id: 'jie-lu'}, {id: 'xuyang-wu'}];
  assert.equal(resolveRecordTarget(people, 'person', 'person-1', {allowIndexAlias: true}), 'person-xuyang-wu');
  assert.equal(resolveRecordTarget(people, 'person', 'person-1', {allowIndexAlias: false}), '');
  assert.equal(resolveRecordTarget(people, 'person', 'person-jie-lu', {allowIndexAlias: false}), 'person-jie-lu');
});

test('显式 legacyIndex 可在 API 快照中提供受控兼容', () => {
  const records = [{id: 'new-id', legacyIndex: 2}];
  assert.equal(resolveRecordTarget(records, 'person', 'person-2'), 'person-new-id');
  assert.equal(resolveRecordTarget(records, 'person', 'person-0'), '');
});
