import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {readCatalog} from '../tools/catalog-data.mjs';

const {analyzePassage, provisions, libraryRules, sourcePassages, sourceDocuments, semanticRoles} = await readCatalog();

test('each mapped provision preserves the transcript and includes sourced semantic roles', () => {
  for (const record of provisions) {
    const proof = sourcePassages[record.passage];
    const {segments, counts, total} = analyzePassage(record.passage);
    assert.equal(segments.map(segment => segment.text).join(''), proof.text);
    const words = proof.text.replace(/^(?:\(\d+\)|[a-z]\.)\s*/u, '').match(/[\p{L}\p{N}]+(?:[,.]\p{N}+)*/gu);
    assert.equal(total, words.length, record.id);
    assert.ok(total > (counts.unmapped || 0), record.id);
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
    const map = libraryRules[record.doc][record.passage];
    assert.ok(map.rules.length || map.classifications?.length);
    (map.scope || []).forEach(verifyTerm);
    for (const rule of [...map.rules, ...(map.classifications || [])]) {
      assert.ok(Array.isArray(rule.when) && Boolean(rule.then?.length) !== Boolean(rule.thenNot?.length));
      [...rule.when, ...(rule.unless || []), ...(rule.then || rule.thenNot), ...(rule.refs || [])].forEach(verifyTerm);
    }
  }
});

test('a provision with no annotations retains its wording and reports unmapped words', async () => {
  const text = 'Dette er en eksempeltekst.';
  const source = await readFile(new URL('../site/js/library-annotations.js', import.meta.url), 'utf8');
  const {counts, segments} = runInNewContext(source + '\nanalyzePassage("example")', {
    sourceCatalog:{semantic:{}},
    sourcePassages:{example:{doc:'demo',text}}
  });
  assert.equal(counts.unmapped, 4);
  assert.equal(segments.map(segment => segment.text).join(''), text);
});
