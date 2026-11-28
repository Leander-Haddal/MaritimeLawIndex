const provisionsPerPage=4;
const resultRows=new Map();
let resultPages=[],currentPage=0;

function renderResults() {
  const words=folded(query.value).split(/\s+/).filter(Boolean);
  const groups=recordGroups(words,vesselFilters);
  resultRows.clear();
  resultPages=[];
  for (const group of groups) {
    for (const [,rows] of group.documents) {
      for (const row of rows) {
        if (resultRows.size%provisionsPerPage===0) resultPages.push([]);
        const pageIndex=resultPages.length-1;
        const entry={...row,group,pageIndex};
        resultPages[pageIndex].push(entry);
        resultRows.set(row.record.id,entry);
      }
    }
  }
  byId('count').textContent=resultRows.size+(resultRows.size===1?' result':' results');
  sectionIndex.rebuild(resultPages);
  selectSource(resultPages[0]?.[0].record || null,null,false);
}

function appendPageCards(list,rows) {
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
    documentGroup.append(recordCard(record));
  }
}

function renderResultPage(anchor=chosen) {
  const list=byId('results');
  const pager=byId('result-pagination');
  pager.hidden=!resultRows.size;
  const totalPages=resultPages.length;
  currentPage=resultRows.get(anchor?.id)?.pageIndex ?? 0;
  const rows=resultPages[currentPage] || [];
  list.replaceChildren();
  if (rows.length) {
    appendPageCards(list,rows);
  } else {
    const empty=element('div','empty');
    empty.append(element('h3','','No matching provisions'),element('p','','Remove a tag or change its value to widen the search.'),button('Clear search and filters','text-button',()=>setProfile({must:[],any:[]})));
    list.append(empty);
  }
  const position=rows.length?'Page '+(currentPage+1)+' of '+totalPages:'';
  byId('page-position').textContent=position;
  byId('previous-page').disabled=currentPage===0;
  byId('next-page').disabled=currentPage+1>=totalPages;
  byId('search-status').textContent=resultRows.size+' matching provisions. '+position;
}

function setupPagination() {
  function turnPage(step) {
    const first=resultPages[currentPage+step]?.[0];
    if (!first) return;
    selectSource(first.record,null,false);
    const section=byId('provision-list');
    section.focus({preventScroll:true});
    section.scrollIntoView({block:'start'});
  }
  byId('previous-page').onclick=()=>turnPage(-1);
  byId('next-page').onclick=()=>turnPage(1);
}
