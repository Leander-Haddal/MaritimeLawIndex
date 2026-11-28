const expanded = new Set();

function tagClass(role) {
  if (['Requirement','Exclusion'].includes(role)) return 'requirement';
  if (['Scope','Territorial scope','Reference'].includes(role)) return 'scope';
  return '';
}

function createResultCard(record, className='') {
  const card = element('article',['card',className,record===chosen ? 'selected' : ''].filter(Boolean).join(' '));
  card.dataset.record = record.id;
  card.id = 'card-'+record.id;
  card.addEventListener('click',event=>{
    if (event.target.closest('button,a')) return;
    const selection=window.getSelection();
    if (selection && !selection.isCollapsed && card.contains(selection.anchorNode)) return;
    selectResult(record,null,true);
  });
  return card;
}

function resultDetailsButton(record, label, title, description) {
  const details = button(label,'section-id',()=>selectResult(record,null,true));
  details.title = title;
  details.setAttribute('aria-label',description);
  details.setAttribute('aria-controls','evidence');
  details.setAttribute('aria-pressed',String(record===chosen && !chosenTag));
  return details;
}

function resultTitle(record, level, title, tooltip) {
  const heading = element(level);
  const open = button(title,'title-button',()=>openDocument(record.doc,record.passage,title));
  open.title = tooltip;
  open.setAttribute('aria-haspopup','dialog');
  heading.append(open);
  return heading;
}

function appendResultTags(card, record) {
  const {matches}=resultRows.get(record.id);
  const tags = element('div','tags');
  const matchingTags=new Set(matches.map(match=>match.tag));
  const ordered=[...new Set([...matchingTags,...record.tags])];
  const isOpen = expanded.has(record.id);
  let visible = isOpen ? ordered : ordered.slice(0,Math.max(3,matchingTags.size));
  if (record === chosen && chosenTag && !visible.includes(chosenTag)) visible = [...visible,chosenTag];
  for (const tag of visible) {
    const chip = button(tag.label,'tag '+tagClass(tag.role),()=>selectResult(record,tag,true));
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
  if (visible.length < record.tags.length || isOpen) {
    const more = button(isOpen ? 'Fewer tags' : '+'+(record.tags.length-visible.length)+' more','more',()=>{
      if (isOpen) expanded.delete(record.id); else expanded.add(record.id);
      renderResultPage(record);
      byId('card-'+record.id).querySelector('.more')?.focus();
    });
    more.setAttribute('aria-expanded',String(isOpen));
    tags.append(more);
  }
  if (tags.childElementCount) card.append(tags);
  for (const note of new Set(matches.map(match=>match.note).filter(Boolean))) card.append(element('p','range-note',note));
}

function provisionCard(record) {
  const passage = sourcePassages[record.passage];
  const card = createResultCard(record);
  const header = element('div','result-title-row');
  const meta = element('div','card-meta');
  const details = resultDetailsButton(record,record.cite,'View provision source',
    'View provision source for '+record.cite+' '+record.title);
  meta.append(details,element('span','page-id','p. '+passage.page));
  header.append(resultTitle(record,'h5',record.title,'Open this provision in the original PDF'),meta);

  const quote = element('blockquote','card-quote');
  quote.lang = sourceDocuments[record.doc].language || 'nb';
  const transcript = element('span','card-transcript',passage.text);
  const [left,top,right,bottom] = passage.boxes[0];
  const w = right-left+2;
  const printed = sourceCrop(passage,[left-1,top-1,w,bottom-top+2],false);
  printed.classList.add('card-print');
  printed.style.maxWidth=(w*1.5/16)+'rem';
  quote.append(printed,transcript);
  card.append(header,quote);
  appendResultTags(card,record);
  return card;
}

function sourceCard(record) {
  const doc = sourceDocuments[record.doc];
  const card = createResultCard(record,'source-card');
  const header = element('div','result-title-row');
  const meta = element('div','card-meta');
  meta.append(resultDetailsButton(record,doc.id,'View source details','View source details for '+doc.title));
  header.append(resultTitle(record,'h3',doc.title,'Open the original PDF'),meta);
  const count = record.provisionCount + (record.provisionCount===1 ? ' mapped provision' : ' mapped provisions');
  card.append(header,element('p','source-card-summary',doc.authority+' · '+count));
  appendResultTags(card,record);
  return card;
}
