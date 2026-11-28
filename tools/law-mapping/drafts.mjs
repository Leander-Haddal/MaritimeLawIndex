import {fileURLToPath} from 'node:url';
import {mapNorwegian} from './norwegian.mjs';
import {sectionLaw} from './structure.mjs';

function draftUnits(units) {
  return units.map((unit,index) => ({id:'unit-'+(index+1),...unit,...mapNorwegian(unit)}));
}

export function summarize(units) {
  const summary = {units:units.length, unitsWithRules:0, ruleCandidates:0, unitsWithReviewNotes:0,
    words:0, unmappedWords:0};
  for (const {logic,semantic,review} of units) {
    summary.unitsWithRules += Number(logic.rules.length > 0);
    summary.ruleCandidates += logic.rules.length;
    summary.unitsWithReviewNotes += Number(review.length > 0);
    summary.words += semantic.total;
    summary.unmappedWords += semantic.counts.unmapped || 0;
  }
  return summary;
}

export function draftFile(source) {
  const {units,headings,ignoredFurniture} = sectionLaw(source);
  const mapped = draftUnits(units);
  const pages = source.pages.map(({number,text}) => ({number,textLength:text.length,hasText:Boolean(text.trim())}));
  const review = [];
  if (pages.length !== source.pageCount) review.push('Only the selected page range was processed.');
  const blank = pages.filter(page => !page.hasText);
  if (blank.length) review.push('Pages without extracted text: ' + blank.map(page => page.number).join(', ') + '.');
  if (!headings.some(heading => heading.kind === 'section')) review.push('No numbered section headings were recognized.');
  if (source.kind === 'pdf') review.push('Verify reading order, tables and text against the PDF.');
  return {name:source.name,path:source.path,kind:source.kind,sha256:source.sha256,pageCount:source.pageCount,
    pages,headings,ignoredFurniture,units:mapped,summary:summarize(mapped),review};
}

function proofTerms(items) {
  return items.flatMap(item => item.options ? proofTerms(item.options) : [item.proof]);
}

function manualAudit(passage, catalog) {
  const proof = catalog.sourcePassages[passage];
  const map = catalog.libraryRules[proof.doc]?.[passage];
  const branches = [...(map?.rules || []),...(map?.classifications || [])];
  const proofIds = new Set(proofTerms([...(map?.scope || []),...branches.flatMap(rule => [
    ...rule.when,...(rule.then || rule.thenNot || []),...(rule.refs || [])
  ])]));
  const outside = [...proofIds].filter(id => {
    const evidence = catalog.sourcePassages[id];
    return evidence.doc !== proof.doc || evidence.page !== proof.page || !proof.text.includes(evidence.text);
  });
  return {manualRuleCount:map?.rules.length || 0, manualClassificationCount:map?.classifications?.length || 0,
    manualSemanticCounts:catalog.analyzePassage(passage).counts,
    manualEvidenceOutsideExcerpt:outside.map(id => {
      const {doc,page,citation,text} = catalog.sourcePassages[id];
      return {id,sourceId:catalog.sourceDocuments[doc].id,page,citation,text};
    })};
}

export function draftCatalog(catalog) {
  return Object.entries(catalog.sourceDocuments).map(([key,source]) => {
    const records = catalog.provisions.filter(record => record.doc === key)
      .sort((a,b)=>a.section-b.section || a.paragraph-b.paragraph);
    const units = draftUnits(records.map(record => {
      const passage = catalog.sourcePassages[record.passage];
      const amendment = /^(?:forskrift om endring|\s*forskrift\b.*\bskal lyde\b)/iu.test(source.officialTitle) ||
        record.topic === 'Amendments';
      return {citation:record.cite,title:record.title,kind:'catalog-excerpt',context:amendment ? ['amendment'] : [],
        text:passage.text,locations:[{page:passage.page,start:0,end:passage.text.length,
          excerptId:record.passage,excerptBoxes:passage.boxes}],audit:manualAudit(record.passage,catalog)};
    }));
    const pages = [...new Set(units.flatMap(unit => unit.locations.map(location => location.page)))].sort((a,b)=>a-b)
      .map(number => ({number,hasText:true}));
    return {name:source.id+' · '+source.title,path:fileURLToPath(new URL('../../site/'+source.pdf,import.meta.url)),
      kind:'catalog',sha256:source.sha256,pageCount:source.pages,pages,units,summary:summarize(units),
      review:['Sample uses current catalog excerpts. Coverage of the full edition was not measured.']};
  });
}
