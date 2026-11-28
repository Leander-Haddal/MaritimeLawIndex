const query = byId('query');
const sourceLevel = byId('result-by-source');
const phoneSearch = matchMedia('(width < 48em)');
let chosen=null, chosenTag=null, proofIndex=0;

function selectResult(record, tag, scroll) {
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

const sectionIndex=createSectionIndex(record=>selectResult(record,null,false));

function setProfile(profile) {
  vesselFilters.must=profile.must;vesselFilters.any=profile.any;query.value='';expanded.clear();
  closeTagSuggestions();
  refreshSearch();
}
byId('close-editor').onclick=()=>byId('filter-editor').close();
setupTagSearch();
setupTagDragging();
setupPagination();
byId('result-level').addEventListener('change',renderResults);
document.addEventListener('keydown',event=>{
  if (event.key==='/' && !document.querySelector('dialog[open]') && !/INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) {
    event.preventDefault();query.focus();
  }
});
setProfile({must:[],any:[]});
