import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {readCatalog} from '../tools/catalog-data.mjs';
import {draftCatalog,draftFile,summarize} from '../tools/law-mapping/drafts.mjs';
import {readLawFile} from '../tools/law-mapping/input.mjs';
import {mapNorwegian} from '../tools/law-mapping/norwegian.mjs';
import {renderReport} from '../tools/law-mapping/report.mjs';

function map(text, context=[]) {
  const result = mapNorwegian({text,context});
  assert.equal(result.semantic.segments.map(segment=>segment.text).join(''),text);
  for (const segment of result.semantic.segments) assert.equal(text.slice(segment.start,segment.end),segment.text);
  const spans = result.logic.rules.flatMap(rule=>[rule.span,rule.subject,rule.then,...(rule.when?.terms || []),...rule.references]);
  for (const span of spans.filter(Boolean)) assert.equal(text.slice(span.start,span.end),span.text);
  return result;
}

test('maps conditions and prohibition wording while retaining Norwegian text offsets', () => {
  const obligation = map('(1) Lukket skip med største lengde under 15 meter skal ha minst to vanntette skott.');
  const [duty] = obligation.logic.rules;
  assert.equal(duty.kind,'obligation');
  assert.equal(duty.subject.text,'Lukket skip');
  assert.equal(duty.when.terms[0].text,'største lengde under 15 meter');
  assert.equal(duty.then.text,'skal ha minst to vanntette skott.');
  assert.equal(obligation.semantic.counts.unmapped,undefined);

  const {logic} = map('Hvis enten havnen er stengt eller farleden er sperret, skal skipet ikke gå ut.');
  assert.equal(logic.rules[0].kind,'prohibition');
  assert.equal(logic.rules[0].when.operator,'any');
  assert.deepEqual(logic.rules[0].when.terms.map(item=>item.text),['havnen er stengt','farleden er sperret']);
  const both = map('Når både havnen er åpen og farleden er klar, må skipet føre lys.');
  assert.equal(both.logic.rules[0].when.operator,'all');

  const relative = map('Fartøy som fører mer enn 12 passasjerer, skal ha sertifikat.');
  assert.equal(relative.logic.rules[0].when.terms[0].text,'som fører mer enn 12 passasjerer');
});

test('retains citations, explicitly defined terms, and limits on scope', () => {
  const result = map('Skipet skal følge § 8 andre ledd bokstav a, jf. § 9. Med farled menes merket seilingsrute. Forskriften gjelder ikke for fritidsfartøy.');
  assert.deepEqual(result.logic.rules.map(rule=>rule.kind),['obligation','definition','scope-exclusion']);
  assert.deepEqual(result.logic.references.map(ref=>ref.text),['§ 8 andre ledd bokstav a','§ 9']);
  assert.deepEqual(result.review.map(item=>item.code).sort(),['linked-scope','reference']);
  assert.ok(result.semantic.counts.reference > 0);
});

test('flags exceptions, amendments, lists and dependent clauses without creating standalone duties from them', () => {
  const exception = map('Skipet skal føre lys, med mindre fartøyet ligger til kai.');
  assert.equal(exception.logic.rules.length,0);
  assert.equal(exception.review[0].code,'exception');

  const amendment = map('§ 4 skal lyde: Skipet skal føre lys. Skipet skal ha to radioer.');
  assert.equal(amendment.logic.rules.length,0);
  assert.ok(amendment.review.some(item=>item.code==='amendment'));
  const list = map('Skipet skal føre lys.\na. Hvitt lys\nb. Rødt lys',['list']);
  assert.equal(list.logic.rules.length,0);
  assert.ok(list.semantic.counts.obligation > 0);

  const dependent = map('Skipet skal ha tre skott, der ett av skottene skal være vanntett.');
  assert.equal(dependent.logic.rules.length,1);
  assert.equal(dependent.logic.rules[0].then.text,'skal ha tre skott');
  assert.ok(dependent.review.some(item=>item.code==='dependent-clause'));
});

test('preserves physical PDF page and text offsets in a catalog edition', async () => {
  const {sourceDocuments,sourcePassages,provisions} = await readCatalog();
  const sample = provisions.find(record => sourceDocuments[record.doc].pages > 1) || provisions[0];
  assert.ok(sample, 'Expected a source with mapped text');
  const doc = sourceDocuments[sample.doc];
  const pageNumber = sourcePassages[sample.passage].page;
  const pdf = fileURLToPath(new URL('../site/' + doc.pdf,import.meta.url));
  const source = await readLawFile(pdf,[pageNumber,pageNumber]);
  const report = draftFile(source);
  assert.equal(report.pageCount,doc.pages);
  assert.deepEqual(report.pages.map(page=>page.number),[pageNumber]);
  assert.ok(report.units.length);
  for (const unit of report.units) {
    for (const location of unit.locations) {
      const page = source.pages.find(item=>item.number===location.page);
      assert.equal(page.text.slice(location.pageStart,location.pageEnd),unit.text.slice(location.start,location.end));
    }
  }
  if (doc.pages > 1) assert.equal(report.review[0],'Only the selected page range was processed.');
});

test('keeps page-spanning text together and marks list context and empty pages', () => {
  const pages = [{number:1,text:'§ 3. Plikter\n(1) Skipet skal\nføre lys.'},
    {number:2,text:'Rederiet skal føre journal.\n(2) Journalen skal inneholde:\na. Dato\nb. Sted'}, {number:3,text:''}];
  const draft = draftFile({kind:'text',pages,pageCount:3});
  assert.deepEqual(draft.units.map(unit=>unit.citation),['§ 3(1)','§ 3(2)']);
  assert.deepEqual(draft.units[0].locations.map(item=>item.page),[1,1,2]);
  assert.equal(draft.units[0].logic.rules.length,2);
  assert.ok(draft.units[1].review.some(item=>item.code==='list'));
  assert.match(draft.review[0],/Pages without extracted text: 3/);
});

test('audits current samples and escapes source wording in the HTML review', async () => {
  const catalog = await readCatalog();
  const documents = draftCatalog(catalog);
  const units = documents.flatMap(doc=>doc.units);
  assert.equal(units.length,catalog.provisions.length);
  assert.equal(documents.length,Object.keys(catalog.sourceDocuments).length);
  assert.ok(units.every(unit=>unit.audit.manualRuleCount || unit.audit.manualClassificationCount));
  const custom = draftFile({kind:'text',name:'<example>',path:'input.txt',pageCount:1,
    pages:[{number:1,text:'Rederiet skal føre <script>.'}]});
  const report = renderReport({documents:[...documents,custom],summary:summarize(units),errors:[]},'.');
  assert.match(report,/Semantic map/);
  assert.match(report,/Logic map/);
  assert.match(report,/\.pdf#page=\d+/);
  assert.match(report,/&lt;script&gt;/);
  assert.doesNotMatch(report,/<script>/);
});
