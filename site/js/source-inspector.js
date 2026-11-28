function focusEvidence() {
  byId('search-columns').dataset.view='evidence';
  const panel=byId('evidence');
  panel.focus({preventScroll:true});
  panel.scrollIntoView({block:'start'});
}

function returnToResults() {
  byId('search-columns').dataset.view='results';
  if (!byId('card-'+chosen.id)) renderResultPage(chosen);
  const active=byId('results').querySelector('[aria-pressed="true"]');
  active?.focus({preventScroll:true});
  active?.closest('.card')?.scrollIntoView({block:'nearest'});
  sectionIndex.markCurrent(chosen.id);
}

function editionMetadata(doc) {
  return [['Jurisdiction',sourceCountry(doc)],['Issuing authority',doc.authority],['Edition',doc.edition],
    ['Published',doc.published],['Effective from',doc.effective]];
}

function evidenceMetadata(details) {
  const meta=element('dl','proof-meta');
  for (const [key,value] of details) meta.append(element('dt','',key),element('dd','',value || 'Unverified'));
  return meta;
}

function editionName(doc) {
  const name=element('p','source-name',doc.officialTitle);
  name.lang=doc.language || 'nb';
  return name;
}

function originalPdfButton(key, passageId, heading) {
  const open=button('View original PDF','primary',()=>openDocument(key,passageId,heading));
  open.setAttribute('aria-haspopup','dialog');
  return open;
}

function publisherOriginal(doc, page) {
  const name=doc.publisherName || (new URL(doc.publisher,document.baseURI).hostname==='lovdata.no' ? 'Lovdata' : '');
  const original=element('a','publisher-link',name ? 'Publisher original · '+name : 'Publisher original');
  original.href=doc.publisher+(page ? '#page='+page : '');
  original.target='_blank';
  original.rel='noopener';
  return original;
}

function renderSourceDetails(body, record) {
  const doc=sourceDocuments[record.doc];
  const actions=element('div','inspector-actions');
  actions.append(originalPdfButton(record.doc,null,doc.title),publisherOriginal(doc));
  body.append(element('h3','',doc.title),editionName(doc),
    evidenceMetadata([['Source ID',doc.id],['PDF pages',doc.pages],...editionMetadata(doc)]),actions);
}

function renderEvidence() {
  const panel=byId('evidence');
  const header=element('div','inspector-head');
  const sources=sourceLevel.checked;
  const title=element('h2','',chosenTag ? 'Tag evidence' : sources ? 'Source details' : 'Provision source');
  title.id='evidence-title';
  header.append(element('span','doc-icon'),title);
  const body=element('div','inspector-body');
  panel.replaceChildren(header,body);
  if (!chosen) {
    body.append(element('p','',sources?'No source selected.':'No provision selected.'));
    return;
  }
  header.append(button('Back to results','text-button mobile-results',returnToResults));
  const back=button(sources?'Back to source result':'Back to provision','text-button back-to-provision',returnToResults);
  if (sources && !chosenTag) {
    renderSourceDetails(body,chosen);
    body.append(back);
    return;
  }

  const tag=chosenTag;
  const passageId=tag ? tag.proofs[proofIndex] : chosen.passage;
  const proof=sourcePassages[passageId],doc=sourceDocuments[proof.doc];
  const heading=tag ? tag.label : chosen.title;
  body.append(element('div','small-label',tag ? tag.role : proof.citation),element('h3','',heading));
  if (!tag) body.append(editionName(doc));

  const frame=element('figure','proof-frame');
  const caption=element('figcaption','proof-caption');
  caption.append(element('span','','Original PDF excerpt'),element('span','','p. '+proof.page));
  frame.append(caption,croppedEvidence(proof,Boolean(tag)));
  const quote=element('blockquote','proof-quote',proof.text);
  quote.lang=doc.language || 'nb';
  body.append(frame,quote);
  if (tag && tag.proofs.length>1) body.append(proofNavigation(tag.proofs.length));

  const details=[['Source ID',doc.id],['Source location',proof.citation]];
  if (tag) {
    const assignment=tag.proofAssignments?.get(passageId) || tag;
    details.push(['Tag origin',assignment.origin || (assignment.proofs.length>1 ? 'Linked evidence' : 'Direct wording')]);
    if (assignment.conditions?.length) details.push(['Rule conditions',assignment.conditions.join(' OR ')]);
  } else {
    details.push(['PDF page',proof.page+' of '+doc.pages],...editionMetadata(doc));
  }

  const actions=element('div','inspector-actions');
  actions.append(originalPdfButton(proof.doc,passageId,heading));
  if (tag) {
    for (const [group,name] of Object.entries(groupNames)) {
      const value=concepts[tag.concept].type==='choice' ? tag.criterion.value
        : tag.criterion?.values?.length===1 ? tag.criterion.values[0] : '';
      const seed=newFilter(tag.concept,value,'exact',tag.criterion?.kind || '');
      actions.append(button('Add to '+name.toLowerCase(),'text-button',()=>addTag(group,seed)));
    }
  } else {
    actions.append(publisherOriginal(doc,proof.page));
  }
  body.append(evidenceMetadata(details),actions,back);
}

function proofNavigation(count) {
  const nav=element('div','proof-nav');
  const cycle=delta=>{
    proofIndex+=delta;
    renderEvidence();
    focusEvidence();
  };
  const prev=button('Previous','',()=>cycle(-1)),next=button('Next','',()=>cycle(1));
  prev.disabled=proofIndex===0;
  next.disabled=proofIndex===count-1;
  nav.append(prev,element('span','','Source '+(proofIndex+1)+' of '+count),next);
  return nav;
}
