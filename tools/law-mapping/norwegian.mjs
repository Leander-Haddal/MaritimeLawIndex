const referencePattern = /§{1,2}\s*\d+(?:[-–]\d+)*(?:[a-z])?(?:\s+(?:første|andre|tredje|fjerde|femte|sjette|sjuende|åttende|niende|tiende)\s+ledd)?(?:\s+bokstav\s+[a-z])?|\bFOR-\d{4}-\d{2}-\d{2}-\d+\b|\b(?:kapittel|artikkel|regel)\s+\d+(?:[.\/-]\d+)*|(?<!\p{L})(?:lov|forskrift)\s+\d{1,2}\.\s+\p{L}+\s+\d{4}\s+nr\.\s+\d+/giu;
const number = '\\d+(?:[.,]\\d+)?';
const unit = '(?:meter|m|tonn|kg|passasjerer|knop|nautiske mil)';
const quantityPattern = new RegExp('(?<![\\p{L}\\p{N}])(?:(?:under|over|minst|høyst|maksimalt|mer enn|mindre enn)\\s+' + number + '(?:\\s+' + unit + ')?|' + number + '(?:\\s+' + unit + ')?\\s+eller\\s+(?:mer|mindre|færre)(?:\\s+' + unit + ')?)(?![\\p{L}\\p{N}])','giu');
const datePattern = /(?<!\p{N})(?:(?:før|etter|innen|fra)\s+)?\d{1,2}\.\s+(?:januar|februar|mars|april|mai|juni|juli|august|september|oktober|november|desember)\s+\d{4}(?!\p{N})/giu;
const connectorPattern = /(?<!\p{L})(?:dersom|hvis|når|med|og|eller|som|der|hvor|jf\.)(?!\p{L})/giu;
const modalPattern = /(?<!\p{L})(?:skal|må)(?!\p{L})(?:\s+ikke(?!\p{L}))?/giu;
const invertedProhibition = /^(?:skal|må)\s+(?:skipet|fartøyet|rederiet|føreren|kapteinen|det|den|de)\s+ikke(?!\p{L})/iu;
const scopePattern = /^(?<subject>[^,;:]+?)\s+(?<effect>gjelder\s+(?:(?<limit>ikke|kun|bare|også)\s+)?(?:for|i|på)\s+.+)$/diu;
const definitionPattern = /^(?:med\s+(?<described>[^,;:]+?)\s+(?<meaning>menes\s+.+)|(?<defined>[^,;:]+?)\s+(?<definition>betyr\s+.+))$/diu;
const explicitCondition = /^(?:dersom|hvis|når)\s+(?<condition>[^,;:]+),\s*(?<subject>[^,;:]*?)\s*(?<!\p{L})(?:skal|må)(?!\p{L})/diu;
const measureCondition = /^(?<subject>[^,;:]+?)\s+med\s+(?<condition>(?:(?:største\s+)?lengde|bruttotonnasje|dypgående)\b.+)$/diu;
const relativeCondition = /^(?<subject>[^,;:]+?)\s+(?<condition>(?:som|uten)\s+[^,;:]+)$/diu;
const relativeSubject = /(?<!\p{L})(?:som|der|hvor|og|eller)(?!\p{L})/iu;
const complexQualifier = /(?<!\p{L})(?:med mindre|med unntak av|unntatt|så lenge|forutsatt(?: at)?|selv om|bare dersom|kun dersom|når|hvis|dersom|etter at|før det|bare hvis)(?!\p{L})/iu;
const amendmentCue = /\b(?:skal lyde|skal endres(?: til)?|oppheves|endres slik|gjøres følgende endringer|trer i stedet for)\b/iu;
const markerPattern = /^\s*(?:\(\d+\)|[a-zæøå][.)])(?=\s|$)\s*/iu;
const words = /[\p{L}\p{N}]+(?:[,.]\p{N}+)*/gu;
const segmenter = new Intl.Segmenter('nb',{granularity:'sentence'});
const roles = ['unmapped','marker','subject','criterion','obligation','reference','scope','definition','connector'];

const notes = {
  amendment:'Verify the amended instrument, wording and effective date.',
  list:'Verify how the lead-in applies to each list item or table entry.',
  unlocated:'The extracted text lacks a verified section or paragraph boundary.',
  exception:'Verify the exception or condition and which rule it modifies.',
  'dependent-clause':'A dependent clause is present. Verify how it attaches to the main rule.',
  'linked-scope':'Verify the scope of this clause together with the surrounding provisions.',
  'complex-duty':'Verify the subject, qualifications and relationships between the modal verbs.',
  classification:'Verify the legal classification and its relationship to the surrounding rule.',
  reference:'Resolve the cited provision or instrument against the relevant source edition.',
  'unrecognized-rule':'No supported rule pattern covers this passage.',
  'no-text':'No usable text was extracted. An OCR or structured source is needed.'
};

function phrase(text, start, end) {
  const raw = text.slice(start, end);
  const leading = raw.length - raw.trimStart().length;
  const value = raw.trim();
  return {start:start+leading, end:start+leading+value.length, text:value};
}

function fromGroup(text, start, match, group) {
  const indexes = match.indices.groups[group];
  return indexes ? phrase(text,start+indexes[0],start+indexes[1]) : null;
}

function matches(pattern, text, start=0, end=text.length) {
  const flattened = text.slice(start,end).replace(/\n/g,' ');
  return Array.from(flattened.matchAll(pattern), match => phrase(text,start+match.index,start+match.index+match[0].length));
}

function sentences(text, start) {
  const masked = text.slice(start).replace(/\n/g,' ')
    .replace(/(?<!\p{L})(?:jf|nr|mv|osv|ca|f\.eks|bl\.a)\./giu, value => value.replaceAll('.','·'))
    .replace(/(?<=\d)\.(?=\s+(?:januar|februar|mars|april|mai|juni|juli|august|september|oktober|november|desember)\b)/giu,'·');
  return Array.from(segmenter.segment(masked), ({segment,index}) => phrase(text,start+index,start+index+segment.length))
    .filter(item => /[\p{L}\p{N}]/u.test(item.text));
}

function conditions(text, value) {
  if (!value) return null;
  const combined = value.text.replace(/\n/g,' ')
    .match(/^(?<lead>både|enten)\s+(?<first>.+?)\s+(?<join>og|eller)\s+(?<second>.+)$/diu);
  if (combined && ((combined.groups.lead.toLowerCase() === 'både') === (combined.groups.join.toLowerCase() === 'og')) &&
      !relativeSubject.test(combined.groups.first) && !relativeSubject.test(combined.groups.second)) {
    return {operator:combined.groups.join.toLowerCase()==='og' ? 'all' : 'any',
      terms:['first','second'].map(key => fromGroup(text,value.start,combined,key))};
  }
  return {operator:'verbatim',terms:[value]};
}

function dutyCandidate(text, sentence, plain, flag) {
  const dependent = plain.search(/,\s*der\s+/iu);
  const main = dependent < 0 ? plain : plain.slice(0,dependent);
  const [modal,...extra] = [...main.matchAll(modalPattern)];
  if (!modal) return null;
  if (dependent >= 0) flag('dependent-clause',phrase(text,sentence.start+dependent,sentence.end));
  const explicit = main.match(explicitCondition);
  const prefix = main.slice(0,modal.index).trimEnd().replace(/,\s*$/u,'').trimEnd();
  const qualified = explicit || prefix.match(measureCondition) || prefix.match(relativeCondition);
  const subject = qualified ? fromGroup(text,sentence.start,qualified,'subject')
    : phrase(text,sentence.start,sentence.start+prefix.length);
  const criterion = qualified ? fromGroup(text,sentence.start,qualified,'condition') : null;
  const outcome = phrase(text,sentence.start+modal.index,sentence.start+main.length);
  const effect = main.slice(modal.index);
  const inverted = explicit && !subject?.text;
  const negative = /\sikke$/iu.test(modal[0]) || (inverted && invertedProhibition.test(effect));
  if (/(?:anses|regnes|betraktes)\s+som\b/iu.test(main.slice(modal.index))) {
    flag('classification',outcome);
    return null;
  }
  if (extra.length || !/\p{L}/u.test(main.slice(modal.index+modal[0].length)) || /[:;]/u.test(main) ||
      (!explicit && (!subject?.text || /[,;]/u.test(subject.text) || relativeSubject.test(subject.text) || /^for\s/iu.test(subject.text))) ||
      (!criterion && /\bmed\b/iu.test(prefix)) || (inverted && !negative && /\bikke\b/iu.test(effect))) {
    flag('complex-duty',sentence);
    return null;
  }
  if (complexQualifier.test(effect) || complexQualifier.test(explicit ? criterion.text : prefix)) {
    flag('exception',sentence);
    return null;
  }
  return {kind:negative ? 'prohibition' : 'obligation',
    subject:subject?.text ? subject : null, when:conditions(text,criterion), then:outcome};
}

function semanticMap(text, marks) {
  const assignments = new Uint8Array(text.length);
  for (const {start,end,role} of marks.toReversed()) assignments.fill(roles.indexOf(role),start,end);
  const segments = [];
  let start = 0;
  for (let end = 1; end <= text.length; end++) {
    if (assignments[start] !== assignments[end]) {
      segments.push({start,end,text:text.slice(start,end),role:roles[assignments[start]]});
      start = end;
    }
  }
  const counts = {};
  for (const segment of segments) {
    const count = segment.role === 'marker' ? 0 : (segment.text.match(words) || []).length;
    if (count) counts[segment.role] = (counts[segment.role] || 0) + count;
  }
  return {segments,counts,total:Object.values(counts).reduce((sum,count)=>sum+count,0)};
}

export function mapNorwegian(unit) {
  const {text,context} = unit;
  const references = matches(referencePattern,text);
  const referenceMarks = references.map(span => ({...span,role:'reference'}));
  const quantityMarks = [...matches(quantityPattern,text),...matches(datePattern,text)].map(span => ({...span,role:'criterion'}));
  const lexicalMarks = [
    ...matches(modalPattern,text).map(span => ({...span,role:'obligation'})),
    ...matches(connectorPattern,text).map(span => ({...span,role:'connector'}))
  ];
  const semanticMarks = [];
  const rules = [];
  const review = [];
  function flag(code, span) {
    if (!review.some(item => item.code === code && item.span?.start === span?.start)) {
      review.push({code,message:notes[code],...(span ? {span} : {})});
    }
  }
  for (const code of context) flag(code);
  const marker = text.match(markerPattern)?.[0];
  if (marker) semanticMarks.push({start:0,end:marker.length,role:'marker'});
  const clauses = sentences(text,marker?.length || 0);
  const changes = amendmentCue.test(text.replace(/\n/g,' '));
  const blocked = changes || context.some(code => ['amendment','list','unlocated'].includes(code));

  for (const sentence of clauses) {
    const plain = sentence.text.replace(/\n/g,' ');
    const definition = plain.match(definitionPattern);
    const scope = plain.match(scopePattern);
    let candidate;
    if (amendmentCue.test(plain)) {
      flag('amendment',sentence);
      continue;
    }
    if (definition) {
      candidate = {kind:'definition', subject:fromGroup(text,sentence.start,definition,'described') ||
        fromGroup(text,sentence.start,definition,'defined'), when:null,
        then:fromGroup(text,sentence.start,definition,'meaning') || fromGroup(text,sentence.start,definition,'definition')};
    } else if (scope) {
      const limit = scope.groups.limit?.toLowerCase();
      if (limit || complexQualifier.test(scope.groups.effect)) flag('linked-scope',sentence);
      candidate = {kind:limit==='ikke' ? 'scope-exclusion' : 'scope', subject:fromGroup(text,sentence.start,scope,'subject'),
        when:null, then:fromGroup(text,sentence.start,scope,'effect')};
    } else {
      candidate = dutyCandidate(text,sentence,plain,flag);
    }
    if (!candidate) continue;
    if (candidate.subject) semanticMarks.push({...candidate.subject,role:'subject'});
    for (const term of candidate.when?.terms || []) semanticMarks.push({...term,role:'criterion'});
    const role = candidate.kind.startsWith('scope') ? 'scope' : candidate.kind === 'definition' ? 'definition' : 'obligation';
    semanticMarks.push({...candidate.then,role});
    if (!blocked) rules.push({...candidate, span:sentence,
      references:references.filter(reference => reference.start >= sentence.start && reference.end <= sentence.end)});
  }
  if (!rules.length && !review.length) flag(/\p{L}/u.test(text) ? 'unrecognized-rule' : 'no-text');
  if (references.length) flag('reference');
  if (rules.length) {
    for (const sentence of clauses) {
      if (!rules.some(rule => rule.span.start === sentence.start) && !review.some(item => item.span?.start === sentence.start)) {
        flag('unrecognized-rule',sentence);
      }
    }
  }
  return {semantic:semanticMap(text,[...referenceMarks,...quantityMarks,...semanticMarks,...lexicalMarks]),
    logic:{rules,references},review};
}
