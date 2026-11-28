const resultsPerPage=4;
const resultRows=new Map();
let resultPages=[],currentPage=0;

function renderResults() {
  const words=folded(query.value).split(/\s+/).filter(Boolean);
  const sources=sourceLevel.checked;
  const rows=sources ? sourceResultRows(words,vesselFilters)
    : recordGroups(words,vesselFilters).flatMap(group=>group.documents.flatMap(([,entries])=>
      entries.map(row=>({...row,group}))));
  resultRows.clear();
  resultPages=[];
  for (const row of rows) {
    if (resultRows.size%resultsPerPage===0) resultPages.push([]);
    const pageIndex=resultPages.length-1;
    const entry={...row,pageIndex};
    resultPages[pageIndex].push(entry);
    resultRows.set(row.record.id,entry);
  }
  byId('count').textContent=resultRows.size+(resultRows.size===1?' result':' results');
  byId('outline-title-label').textContent=sources?'Source index':'Section index';
  byId('provision-list').setAttribute('aria-label',sources?'Matching sources':'Matching provisions');
  sectionIndex.rebuild(resultPages,sources);
  selectResult(rows[0]?.record || null,null,false);
}

function appendProvisionCards(list,rows) {
  let previousGroup,previousDoc,section,documentGroup;
  for (const {record,group} of rows) {
    if (group!==previousGroup) {
      section=element('section','result-section');
      const header=element('div','result-group');
      const count=element('span','group-count',group.size);
      count.title='Matching provisions in this section across all pages';
      header.append(element('h3','',group.label),element('span','group-rule'),count);
      section.append(header);list.append(section);
      previousGroup=group;previousDoc=null;
    }
    if (record.doc!==previousDoc) {
      const doc=sourceDocuments[record.doc];
      const heading=element('h4','source-heading');
      heading.append(element('span','',doc.short),element('span','result-source-id',doc.id));
      documentGroup=element('div','result-document');
      documentGroup.append(heading);
      section.append(documentGroup);
      previousDoc=record.doc;
    }
    documentGroup.append(provisionCard(record));
  }
}

function renderResultPage(anchor=chosen) {
  const list=byId('results');
  const pager=byId('result-pagination');
  pager.hidden=!resultRows.size;
  const totalPages=resultPages.length;
  currentPage=resultRows.get(anchor?.id)?.pageIndex ?? 0;
  const rows=resultPages[currentPage] || [];
  const resultName=sourceLevel.checked?'source':'provision';
  list.replaceChildren();
  if (!rows.length) {
    const empty=element('div','empty');
    empty.append(element('h3','','No matching '+resultName+'s'),element('p','','Change the search text or filters to widen the search.'),
      button('Clear search and filters','text-button',()=>setProfile({must:[],any:[]})));
    list.append(empty);
  } else if (sourceLevel.checked) {
    for (const {record} of rows) list.append(sourceCard(record));
  } else {
    appendProvisionCards(list,rows);
  }
  const position=rows.length?'Page '+(currentPage+1)+' of '+totalPages:'';
  byId('page-position').textContent=position;
  byId('previous-page').disabled=currentPage===0;
  byId('next-page').disabled=currentPage+1>=totalPages;
  byId('search-status').textContent=resultRows.size+' matching '+resultName+(resultRows.size===1?'':'s')+'. '+position;
}

function setupPagination() {
  function turnPage(step) {
    const first=resultPages[currentPage+step]?.[0];
    if (!first) return;
    selectResult(first.record,null,false);
    const section=byId('provision-list');
    section.focus({preventScroll:true});
    section.scrollIntoView({block:'start'});
  }
  byId('previous-page').onclick=()=>turnPage(-1);
  byId('next-page').onclick=()=>turnPage(1);
}
