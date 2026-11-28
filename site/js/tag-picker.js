function refreshSearch() {
  renderFilterGroups();
  renderResults();
}

function focusChip(group,filter,preferValue=false) {
  const chip=byId(group+'-tags').children[vesselFilters[group].indexOf(filter)];
  if (!chip) return;
  const input=preferValue && (chip.querySelector('input.chip-value') || chip.querySelector('.chip-value'));
  (input || chip.querySelector('.move-chip')).focus({preventScroll:true});
}

function addTag(group,template) {
  const filter={...template};
  vesselFilters[group].push(filter);
  refreshSearch();
  focusChip(group,filter,true);
}

function finishMove(from,to,filter,before=null) {
  moveFilter(vesselFilters,from,to,filter,before);
  refreshSearch();
  focusChip(to,filter);
  byId('search-status').textContent+=' · '+filterLabel(filter)+' moved to '+groupNames[to];
}

function showMoveMenu(group,filter) {
  const dialog=byId('filter-editor'),list=vesselFilters[group];
  byId('edit-title').textContent='Move '+filterName(filter);
  const body=byId('edit-body');
  function action(label,to,before) {
    return button(label,'quiet',()=>{
      dialog.close();
      finishMove(group,to,filter,before);
    });
  }
  const other=group==='must'?'any':'must';
  const index=list.indexOf(filter);
  body.replaceChildren(action('Move to '+groupNames[other],other,null));
  if (index>0) body.append(action('Move earlier',group,list[index-1]));
  if (index<list.length-1) body.append(action('Move later',group,list[index+2]));
  dialog.showModal();
}

function chipSelect(label,choices,value,change) {
  const input=element('select','chip-value');
  input.setAttribute('aria-label',label);
  for (const [key,name] of choices) input.add(new Option(name,key));
  input.value=value;
  input.onchange=()=>change(input.value);
  return input;
}

function appendDateRange(chip,filter) {
  const start=element('input','chip-value');
  const end=element('input','chip-value');
  start.type=end.type='date';
  start.setAttribute('aria-label','Start date (inclusive)');
  end.setAttribute('aria-label','End date (inclusive)');
  start.value=filter.value;
  end.value=filter.endDate || '';
  const error=element('span','chip-error','End date must be on or after the start date.');
  error.setAttribute('role','status');
  function validate() {
    start.max=end.value;
    end.min=start.value;
    error.hidden=!end.validity.rangeUnderflow;
  }
  start.oninput=end.oninput=()=>{
    filter.value=start.value;
    filter.endDate=end.value;
    validate();
    renderResults();
  };
  validate();
  chip.append(start,element('span','chip-unit','to'),end,error);
}

function appendValueControls(chip,filter) {
  const def=concepts[filter.concept],name=filterName(filter);
  if (filter.mode==='between') {
    appendDateRange(chip,filter);
    return;
  }
  if (def.type==='choice') {
    const choices = [['', 'Any '+def.name.toLowerCase()], ...editionTagValues(filter.concept).map(value => [value, value])];
    chip.append(chipSelect(name, choices, filter.value, value => {
      filter.value=value;renderResults();
    }));
    return;
  }
  if (def.type==='flag') {
    chip.append(chipSelect('Flag state',[['','Any flag'],['NO','Norway'],['foreign','Foreign to Norway']],filter.value,value=>{
      filter.value=value;renderResults();
    }));
    return;
  }
  if (!def.type) return;
  if (def.type==='length') {
    chip.append(chipSelect('Length definition',Object.entries(lengthDefinitions),filter.kind,kind=>{
      filter.kind=kind;renderResults();
    }));
  }
  if (filter.concept==='passengers') {
    chip.append(chipSelect('Passenger count',[['exact','Exactly'],['atLeast','At least']],filter.mode,mode=>{
      filter.mode=mode;renderResults();
    }));
  }
  const input=element('input','chip-value');
  input.type=def.type==='date'?'date':'number';
  const unit=def.type==='length'?'m':def.unit || (def.type==='year'?'year':'');
  input.setAttribute('aria-label',name+' optional value'+(unit?' ('+unit+')':''));
  if (input.type==='number') {
    input.min='0';input.step=def.type==='year'||filter.concept==='passengers'?'1':'any';input.placeholder='Any';
  }
  input.value=filter.value;
  input.oninput=()=>{
    if (!input.validity.valid) {input.reportValidity();return;}
    filter.value=input.value;renderResults();
  };
  input.onblur=()=>{if (!input.validity.valid) input.value=filter.value;};
  chip.append(input);
  if (unit && filter.concept!=='passengers') chip.append(element('span','chip-unit',unit));
}

function renderFilterGroups() {
  for (const [group,items] of Object.entries(vesselFilters)) {
    const list=byId(group+'-tags');
    list.replaceChildren();
    for (const [index,filter] of items.entries()) {
      const chip=element('span','filter-chip'),name=filterName(filter);
      chip.setAttribute('role','group');
      chip.setAttribute('aria-label',name+', filter '+(index+1)+' in '+groupNames[group]);
      chip.draggable=true;
      chip.dataset.index=String(index);
      const grip=button('','move-chip',()=>showMoveMenu(group,filter));
      grip.title='Drag '+name+' or choose where to move it';
      grip.setAttribute('aria-label','Move '+name);
      grip.append(element('span','grip-dots'),element('span','chip-name',name));
      chip.append(grip);
      appendValueControls(chip,filter);
      const remove=button('×','remove-chip',()=>{
        items.splice(items.indexOf(filter),1);refreshSearch();
        list.querySelector('.add-tag').focus();
      });
      remove.setAttribute('aria-label','Remove '+name+' from '+groupNames[group]);
      chip.append(remove);list.append(chip);
    }
    list.append(button('+ Add tag','add-tag',()=>focusTagSearch(group)));
  }
}
