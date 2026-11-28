import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const files = ['source-data.js',  'collection.js', 'library-annotations.js', 'library-rules.js'];
const code = files.map(file => readFileSync(new URL('../site/js/' + file, import.meta.url), 'utf8')).join('\n');
const {analyzePassage, provisions, libraryRules, sourcePassages, sourceDocuments, semanticRoles} = runInNewContext(code +
  '\n({analyzePassage, provisions, libraryRules, sourcePassages, sourceDocuments, semanticRoles})');

test('each mapped provision preserves the transcript and counts every word under a sourced role', () => {
  for (const record of provisions) {
    const proof = sourcePassages[record.passage];
    const {segments, counts, total} = analyzePassage(record.passage);
    assert.equal(segments.map(segment => segment.text).join(''), proof.text);
    const words = proof.text.replace(/^(?:\(\d+\)|[a-z]\.)\s*/u, '').match(/[\p{L}\p{N}]+(?:,\d+)?/gu);
    assert.equal(total, words.length, record.id);
    assert.equal(counts.unmapped || 0, 0, record.id);
    for (const part of segments.filter(part => part.step)) {
      assert.ok(semanticRoles[part.role]);
      const evidence = sourcePassages[part.proof];
      assert.equal(evidence.doc, proof.doc);
      assert.equal(evidence.page, proof.page);
      assert.ok(evidence.text.includes(part.text), part.text);
      assert.ok(evidence.boxes.length > 0);
    }
  }
});

test('every library rule and classification has source evidence for its terms, alternatives, and references', () => {
  function verifyTerm(item) {
    if (item.options) {
      assert.ok(item.options.length > 1);
      item.options.forEach(verifyTerm);
      return;
    }
    const proof = sourcePassages[item.proof];
    assert.ok(item.text && proof?.boxes.length && proof.page <= sourceDocuments[proof.doc].pages, item.text);
  }
  for (const record of provisions) {
    const map = libraryRules[record.passage];
    assert.ok(map.rules.length);
    (map.scope || []).forEach(verifyTerm);
    for (const rule of [...map.rules, ...(map.classifications || [])]) {
      assert.ok(rule.when.length && Boolean(rule.then) !== Boolean(rule.thenNot));
      [...rule.when, ...(rule.then || rule.thenNot), ...(rule.refs || [])].forEach(verifyTerm);
    }
  }
});

test('a provision with no annotations retains its wording and reports unmapped words', () => {
  const {counts, segments} = analyzePassage('excluding');
  assert.equal(counts.unmapped, 4);
  assert.equal(segments.map(segment => segment.text).join(''), sourcePassages.excluding.text);
});
