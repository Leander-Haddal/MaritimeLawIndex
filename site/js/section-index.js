function createSectionIndex(onNavigate) {
  const tree=byId('index-tree'),results=byId('results');
  const desktop=matchMedia('(min-width: 75em)');
  const links=new Map();
  let active=null,pinnedScroll=0,queued=false;

  function markCurrent(recordId) {
    pinnedScroll=window.scrollY;
    const next=links.get(recordId);
    if (next===active) return;
    active?.removeAttribute('aria-current');
    active?.closest('.outline-group')?.classList.remove('active');
    active=next;
    active?.setAttribute('aria-current','location');
    active?.closest('.outline-group')?.classList.add('active');
  }

  function jump(record) {
    onNavigate(record);
    const target=byId('card-'+record.id);
    target.scrollIntoView({block:'nearest',behavior:'instant'});
    if (!desktop.matches) target.querySelector('.section-id').focus({preventScroll:true});
    markCurrent(record.id);
  }

  function syncScroll() {
    queued=false;
    if (Math.abs(window.scrollY-pinnedScroll)<1 || !results.getClientRects().length) return;
    const cards=Array.from(results.querySelectorAll('.card'));
    if (!cards.length) return;
    const top=Math.min(120,window.innerHeight*.2);
    const atEnd=window.scrollY+window.innerHeight>=document.documentElement.scrollHeight-1;
    const card=atEnd ? cards.at(-1) : cards.findLast(item=>item.getBoundingClientRect().top<=top) || cards[0];
    markCurrent(card.dataset.record);
  }

  window.addEventListener('scroll',()=>{
    if (!queued) {queued=true;requestAnimationFrame(syncScroll);}
  },{passive:true});
  function resultLink(record, cite, title) {
    const link=button('','outline-link',()=>jump(record));
    link.append(element('span','outline-cite',cite),element('span','',title));
    link.setAttribute('aria-controls','results');
    links.set(record.id,link);
    return link;
  }

  function appendProvisionLinks(page, rows) {
    let previousGroup,previousDoc,section;
    for (const {record,group} of rows) {
      if (group!==previousGroup) {
        section=element('details','outline-group');
        const heading=element('summary','outline-heading',group.label);
        heading.append(element('span','outline-count',group.size));
        section.append(heading);page.append(section);
        previousGroup=group;previousDoc=null;
      }
      if (record.doc!==previousDoc) {
        section.append(button(sourceDocuments[record.doc].short,'outline-source',()=>jump(record)));
        previousDoc=record.doc;
      }
      section.append(resultLink(record,record.cite,record.title));
    }
  }

  function rebuild(pages, sources) {
    tree.replaceChildren();links.clear();active=null;
    for (const [index,rows] of pages.entries()) {
      const page=element('div','outline-page');
      if (pages.length>1) page.append(element('h3','outline-page-label','Page '+(index+1)));
      if (sources) {
        for (const {record} of rows) {
          const doc=sourceDocuments[record.doc];
          page.append(resultLink(record,doc.id,doc.title));
        }
      } else {
        appendProvisionLinks(page,rows);
      }
      tree.append(page);
    }
    if (!pages.length) tree.append(element('p','index-empty',sources?'No matching sources.':'No matching sections.'));
  }
  return {rebuild,markCurrent};
}
