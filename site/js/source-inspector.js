function focusEvidence() {
  byId('search-columns').dataset.view='evidence';
  const panel=byId('evidence');
  panel.focus({preventScroll:true});
  panel.scrollIntoView({block:'start'});
}

function returnToProvision() {
  byId('search-columns').dataset.view='results';
  if (!byId('card-'+chosen.id)) renderResultPage(chosen);
  const active=byId('results').querySelector('[aria-pressed="true"]');
  active?.focus({preventScroll:true});
  active?.closest('.card')?.scrollIntoView({block:'nearest'});
  sectionIndex.markCurrent(chosen.id);
}

function renderEvidence() {
  const panel=byId('evidence');
  const header=element('div','inspector-head');
  const title=element('h2','',chosenTag ? 'Tag evidence' : 'Provision source');
  title.id='evidence-title';
  header.append(element('span','doc-icon'),title);
  const body=element('div','inspector-body');
  panel.replaceChildren(header,body);
  if (!chosen) {
    body.append(element('p','','No provision selected.'));
    return;
  }
  header.append(button('Back to results','text-button mobile-results',returnToProvision));

  const tag=chosenTag;
  const passageId=tag ? tag.proofs[proofIndex] : chosen.passage;
  const proof=sourcePassages[passageId],doc=sourceDocuments[proof.doc];
  const heading=tag ? tag.label : chosen.title;
  body.append(element('div','small-label',tag ? tag.role : proof.citation),element('h3','',heading));
  if (!tag) {
    const sourceName=element('p','source-name',doc.officialTitle);
    sourceName.lang=doc.language || 'nb';
    body.append(sourceName);
  }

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
    details.push(['Tag origin',tag.origin || (tag.proofs.length>1 ? 'Linked evidence' : 'Direct wording')]);
  } else {
    details.push(['PDF page',proof.page+' of '+doc.pages],['Jurisdiction',regionNames.of(doc.jurisdiction)],['Issuing authority',doc.authority],['Edition',doc.edition],
      ['Published',doc.published],['Effective from',doc.effective]);
  }
  const meta=element('dl','proof-meta');
  for (const [key,value] of details) meta.append(element('dt','',key),element('dd','',value || 'Unverified'));

  const actions=element('div','inspector-actions');
  const open=button('View original PDF','primary',()=>openDocument(proof.doc,passageId,heading));
  open.setAttribute('aria-haspopup','dialog');
  actions.append(open);
  if (tag) {
    for (const [group,name] of Object.entries(groupNames)) {
      const value=concepts[tag.concept].sourceField ? tag.criterion.value
        : tag.criterion?.values?.length===1 ? tag.criterion.values[0] : '';
      const seed=newFilter(tag.concept,value,'exact',tag.criterion?.kind || '');
      actions.append(button('Add to '+name.toLowerCase(),'text-button',()=>addTag(group,seed)));
    }
  } else {
    const original=element('a','publisher-link','Publisher original · '+(doc.publisherName || 'Lovdata'));
    original.href=doc.publisher+'#page='+proof.page;
    original.target='_blank';
    original.rel='noopener';
    actions.append(original);
  }
  body.append(meta,actions);
  body.append(button('Back to provision','text-button back-to-provision',returnToProvision));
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
