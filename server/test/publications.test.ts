import assert from 'node:assert/strict'
import test from 'node:test'
import {
  formatAuthorList,
  normalizeDoi,
  publicationToBibtex,
  type BibtexPublication,
} from '../../shared/publications.ts'

const publication: BibtexPublication = {
  citationKey: 'stochastic',
  entryType: 'article',
  title: 'A Stochastic Second-Order Proximal Method for Distributed Optimization',
  year: 2023,
  venue: 'IEEE Control Systems Letters',
  doi: '10.1109/LCSYS.2023.3244740',
  authors: [
    { displayName: 'C. Qiu' },
    { displayName: 'S. Zhu' },
    { displayName: 'Z. Ou' },
    { displayName: 'J. Lu', member: 'jie-lu', memberConfirmed: true },
  ],
}

test('DOI 归一化并拒绝非 DOI 文本', () => {
  assert.equal(normalizeDoi('https://doi.org/10.1109/LCSYS.2023.3244740'), '10.1109/lcsys.2023.3244740')
  assert.equal(normalizeDoi('doi: 10.1000/ABC'), '10.1000/abc')
  assert.equal(normalizeDoi(''), '')
  assert.throws(() => normalizeDoi('not-a-doi'))
})

test('作者显示顺序保持来源顺序，不因成员关系重排', () => {
  assert.equal(formatAuthorList(publication.authors), 'C. Qiu, S. Zhu, Z. Ou, and J. Lu')
  assert.equal(formatAuthorList([{ displayName: 'Single' }]), 'Single')
  assert.equal(formatAuthorList([
    { displayName: 'A' },
    { displayName: 'B' },
    { displayName: 'others' },
  ]), 'A and B et al.')
})

test('自包含 BibTeX 导出保留原始 key、作者位置和 DOI', () => {
  const bib = publicationToBibtex(publication)
  assert.match(bib, /^@article\{stochastic,/)
  assert.match(bib, /author = \{C\. Qiu and S\. Zhu and Z\. Ou and J\. Lu\}/)
  assert.match(bib, /doi = \{10\.1109\/lcsys\.2023\.3244740\}/)
  assert.match(bib, /journal = \{IEEE Control Systems Letters\}/)
  assert.ok(bib.trim().endsWith('}'))
})

test('拒绝无法安全导出的 key、类型、空作者和多行字段', () => {
  assert.throws(() => publicationToBibtex({ ...publication, citationKey: 'bad key' }))
  assert.throws(() => publicationToBibtex({ ...publication, entryType: 'bad type' }))
  assert.throws(() => publicationToBibtex({ ...publication, authors: [] }))
  assert.throws(() => publicationToBibtex({ ...publication, title: 'line one\nline two' }))
})
