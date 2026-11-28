const query = byId('query');
const expanded = new Set();
const phoneSearch = matchMedia('(width < 48em)');
let chosen=null, chosenTag=null, proofIndex=0;

function folded(value) {
  return value.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').trim();
}

function searchable(record) {
  const doc = sourceDocuments[record.doc];
  const terms = [record.title, record.topic, record.cite, doc.id, doc.title, doc.officialTitle, doc.year,
    doc.jurisdiction, regionNames.of(doc.jurisdiction), sourcePassages[record.passage].text];
  for (const tag of record.tags) {
    terms.push(tag.label, tag.role, tag.origin || '', concepts[tag.concept].name, concepts[tag.concept].aliases);
    for (const id of tag.proofs) terms.push(sourcePassages[id].text);
  }
  return folded(terms.join(' '));
}

const regionNames = new Intl.DisplayNames(['en'],{type:'region'});
const searchText = new Map(provisions.map(record => [record.id, searchable(record)]));

function tagClass(role) {
  if (['Requirement','Exclusion'].includes(role)) return 'requirement';
  if (['Scope','Territorial scope','Reference'].includes(role)) return 'scope';
  return '';
}

function selectSource(record, tag, scroll) {
  byId('search-columns').dataset.view=scroll?'evidence':'results';
  chosen = record;
  chosenTag = tag;
  proofIndex = 0;
  renderEvidence();
  renderResultPage(record);
  if (scroll) {
    const heading=byId('evidence-title').getBoundingClientRect();
    if (phoneSearch.matches || heading.top<0 || heading.bottom>window.innerHeight) {
      focusEvidence();
    } else {
      byId('results').querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
    }
  }
  sectionIndex.markCurrent(record?.id);
}

function recordCard(record) {
  const row=resultRows.get(record.id);
  const passage = sourcePassages[record.passage];
  const card = element('article','card' + (record === chosen ? ' selected' : ''));
  const header = element('div','result-title-row');
  const meta = element('div','card-meta');
  const citation = button(record.cite,'section-id',()=>selectSource(record,null,true));
  citation.title = 'View provision source';
  citation.setAttribute('aria-label','View provision source for '+record.cite+' '+record.title);
  citation.setAttribute('aria-controls','evidence');
  citation.setAttribute('aria-pressed',String(record===chosen && !chosenTag));
  meta.append(citation,element('span','page-id','p. '+passage.page));
  card.addEventListener('click',event=>{
    if (event.target.closest('button,a')) return;
    const selection=window.getSelection();
    if (selection && !selection.isCollapsed && card.contains(selection.anchorNode)) return;
    selectSource(record,null,true);
  });
  const heading = element('h5');
  const open = button(record.title,'title-button',()=>openDocument(record.doc, record.passage, record.title));
  open.title = 'Open this provision in the original PDF';
  open.setAttribute('aria-haspopup','dialog');
  heading.append(open);
  header.append(heading,meta);
  const quote = element('blockquote','card-quote');
  quote.lang = sourceDocuments[record.doc].language || 'nb';
  const transcript = element('span','card-transcript',passage.text);
  const [left,top,right,bottom] = passage.boxes[0];
  const w = right-left+2;
  const printed = sourceCrop(passage,[left-1,top-1,w,bottom-top+2],false);
  printed.classList.add('card-print');
  printed.style.maxWidth=(w*1.5/16)+'rem';
  quote.append(printed,transcript);
  const tags = element('div','tags');
  const matchingTags=new Set(row.matches.map(match=>match.tag));
  const ordered=[...new Set([...matchingTags,...record.tags])];
  let visible = expanded.has(record.id) ? ordered : ordered.slice(0,Math.max(3,matchingTags.size));
  if (record === chosen && chosenTag && !visible.includes(chosenTag)) visible = [...visible,chosenTag];
  for (const tag of visible) {
    const chip = button(tag.label,'tag '+tagClass(tag.role),()=>selectSource(record,tag,true));
    chip.setAttribute('aria-label',tag.label);
    chip.setAttribute('aria-controls','evidence');
    chip.setAttribute('aria-pressed',String(record === chosen && chosenTag === tag));
    chip.title = 'View source evidence for '+tag.label;
    if (matchingTags.has(tag)) {
      chip.classList.add('matched-tag');
      chip.setAttribute('aria-description','Matches a selected tag. View its source evidence.');
    }
    tags.append(chip);
  }
  if (visible.length < record.tags.length || expanded.has(record.id)) {
    const isOpen = expanded.has(record.id);
    const more = button(isOpen ? 'Fewer tags' : '+'+(record.tags.length-visible.length)+' more','more',()=>{
      if (isOpen) expanded.delete(record.id); else expanded.add(record.id);
      renderResultPage(record);
      const updated = byId('results').querySelector('[data-record="'+record.id+'"] .more');
      updated?.focus();
    });
    more.setAttribute('aria-expanded',String(isOpen));
    tags.append(more);
  }
  card.dataset.record = record.id;
  card.id='card-'+record.id;
  card.append(header,quote,tags);
  for (const note of new Set(row.matches.map(match=>match.note).filter(Boolean))) card.append(element('p','range-note',note));
  return card;
}

const sectionIndex=createSectionIndex(record=>selectSource(record,null,false));

function setProfile(profile) {
  vesselFilters.must=profile.must;vesselFilters.any=profile.any;query.value='';expanded.clear();
  closeTagSuggestions();
  refreshSearch();
}
byId('close-editor').onclick=()=>byId('filter-editor').close();
setupTagSearch();
setupTagDragging();
setupPagination();
document.addEventListener('keydown',event=>{
  if (event.key==='/' && !document.querySelector('dialog[open]') && !/INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) {
    event.preventDefault();query.focus();
  }
});
setProfile({must:[],any:[]});
