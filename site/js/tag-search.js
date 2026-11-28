const searchableTags=Object.entries(concepts).flatMap(([key,def])=>{
  const aliases=def.sourceField ? [def.aliases,...editionTagValues(key)].join(' ') : def.aliases;
  if (key==='effectiveFrom') return effectiveDateModes.map(mode=>({filter:newFilter(key,'',mode),aliases}));
  return [{filter:newFilter(key),aliases}];
});

let searchGroup='must',suggestedTags=[],activeOption=-1;

function closeTagSuggestions() {
  byId('tag-suggestions').hidden=true;
  query.setAttribute('aria-expanded','false');
  query.removeAttribute('aria-activedescendant');
  activeOption=-1;
}

function chooseSuggestion(entry) {
  const group=searchGroup;
  query.value='';
  closeTagSuggestions();
  searchGroup='must';
  addTag(group,entry.filter);
}

function showTagSuggestions() {
  const terms=folded(query.value).split(/\s+/).filter(Boolean);
  suggestedTags=searchableTags.filter(entry=>{
    const text=folded(filterName(entry.filter)+' '+entry.aliases);
    return terms.every(term=>term==='l' ? /\bl\b/.test(text) : text.includes(term));
  });
  const list=byId('tag-suggestions');
  list.setAttribute('aria-label','Matching tags for '+groupNames[searchGroup]);
  list.replaceChildren();
  closeTagSuggestions();
  for (const [i,entry] of suggestedTags.entries()) {
    const option=button('','tag-option',()=>chooseSuggestion(entry));
    option.id='tag-option-'+i;option.tabIndex=-1;
    option.setAttribute('role','option');option.setAttribute('aria-selected','false');
    const icon=element('span','suggestion-hash','#');
    icon.setAttribute('aria-hidden','true');
    option.append(icon,element('strong','',filterName(entry.filter)));
    option.onmousedown=event=>event.preventDefault();
    list.append(option);
  }
  list.hidden=!suggestedTags.length;
  query.setAttribute('aria-expanded',String(!list.hidden));
}

function focusTagSearch(group) {
  query.focus();query.select();
  searchGroup=group;showTagSuggestions();
}

function setupTagSearch() {
  const form=byId('search-form'),area=form.parentElement,list=byId('tag-suggestions');
  query.onfocus=()=>{searchGroup='must';showTagSuggestions();};
  query.oninput=()=>{showTagSuggestions();refreshSearch();};
  query.onkeydown=event=>{
    if (event.key==='Escape' && !list.hidden) {event.preventDefault();closeTagSuggestions();return;}
    if (!['ArrowDown','ArrowUp'].includes(event.key)) return;
    event.preventDefault();
    if (list.hidden) showTagSuggestions();
    if (!suggestedTags.length) return;
    const last=suggestedTags.length-1;
    if (event.key==='ArrowDown') activeOption=activeOption===last?0:activeOption+1;
    else activeOption=activeOption<=0?last:activeOption-1;
    Array.from(list.children).forEach((option,i)=>option.setAttribute('aria-selected',String(i===activeOption)));
    const selected=list.children[activeOption];
    query.setAttribute('aria-activedescendant',selected.id);
    selected.scrollIntoView({block:'nearest'});
  };
  form.onsubmit=event=>{
    event.preventDefault();
    if (!list.hidden && activeOption>=0) chooseSuggestion(suggestedTags[activeOption]);
    else {closeTagSuggestions();renderResults();}
  };
  document.addEventListener('pointerdown',event=>{if (!area.contains(event.target)) closeTagSuggestions();});
  area.addEventListener('focusout',event=>{
    if (event.relatedTarget && !area.contains(event.relatedTarget)) closeTagSuggestions();
  });
}
