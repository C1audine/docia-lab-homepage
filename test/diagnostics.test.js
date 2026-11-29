import test from 'node:test';
import assert from 'node:assert/strict';
import { loadYaml } from '../scripts/loaders/yaml.js';
import { Report } from '../scripts/lib/report.js';
import { validateData } from '../scripts/lib/schema.js';

test('YAML 语法错误带行号', () => {
  const report = new Report();
  const data = loadYaml('a: 1\nb: [\nc: 3\n', 'bad.yaml', report);
  assert.equal(data, null);
  assert.equal(report.errors.length, 1);
  assert.ok(report.errors[0].line > 0, `expected line > 0, got ${report.errors[0].line}`);
});

test('YAML 重复键错误带行号', () => {
  const report = new Report();
  const data = loadYaml('name: one\nname: two\n', 'duplicate.yaml', report);
  assert.equal(data, null);
  assert.equal(report.errors.length, 1);
  assert.ok(report.errors[0].line > 0, `expected line > 0, got ${report.errors[0].line}`);
});

test('research.summary 可以省略', async () => {
  const result = await validateData('research.schema.json', { title: { en: 'Robust control' } });
  assert.equal(result.valid, true, JSON.stringify(result.errors));
});

test('schema 错误带字段路径与修复提示', async () => {
  const result = await validateData('publication-metadata.schema.json', {
    links: { pdf: 'assets/documents/paper.pdf' }
  });
  assert.equal(result.valid, false);
  const issue = result.errors.find(item => item.field === 'links.pdf');
  assert.ok(issue, JSON.stringify(result.errors));
  assert.match(issue.fix, /http/);
});
