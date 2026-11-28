const vesselFilters = {must:[], any:[]};
const groupNames = {must:'Must include', any:'At least one of'};
const effectiveDateModes = ['before','after','between'];

function newFilter(concept, value='', mode=concept==='published'?'from':'exact', kind='') {
  if (concept==='effectiveFrom' && (mode==='exact' || mode==='between')) {
    return {concept,value,mode:'between',kind,endDate:mode==='exact' ? value : ''};
  }
  return {concept,value,mode,kind};
}

function editionTagValues(concept) {
  const values = provisions.flatMap(record => record.tags
    .filter(tag => tag.concept === concept && tag.criterion?.value !== undefined).map(tag => tag.criterion.value));
  return [...new Set(values)].sort();
}

const lengthDefinitions = {'':'Any definition', LOA:'Length overall (LOA)', L:'Regulatory length (L)'};

function filterName({concept,mode}) {
  if (concept==='published' && mode==='from') return 'Published from';
  if (concept==='effectiveFrom' && effectiveDateModes.includes(mode)) return concepts[concept].name+' '+mode;
  return concepts[concept].name;
}

function filterLabel(filter) {
  const {concept,value,mode}=filter;
  const def=concepts[concept];
  const name=concept==='length' && filter.kind
    ? lengthDefinitions[filter.kind] : filterName(filter);
  if (mode==='between' && (value || filter.endDate)) return name+' · '+(value || '…')+' to '+(filter.endDate || '…');
  if (value==='') return name;
  if (concept==='flag') return value==='NO'?'Flag · Norway':'Flag · Foreign to Norway';
  if (concept==='passengers') return value+(mode==='atLeast'?'+':'')+' passengers';
  if (concept==='length') return name+' · '+value+' m';
  return name+' · '+value+(def.unit?' '+def.unit:'');
}

function moveFilter(groups,from,to,filter,before=null) {
  const source=groups[from],destination=groups[to];
  const index=source.indexOf(filter);
  if (index<0 || before===filter) return filter;
  source.splice(index,1);
  const position=destination.indexOf(before);
  destination.splice(position<0?destination.length:position,0,filter);
  return filter;
}

function valueMeets(value, condition) {
  switch(condition.op) {
    case '<': return value < condition.value;
    case '≤': return value <= condition.value;
    case '>': return value > condition.value;
    case '≥': return value >= condition.value;
    case '=': return value === condition.value;
    default: return false;
  }
}

function passengerOverlap(minimum, condition) {
  let low=minimum, high=Infinity;
  switch(condition.op) {
    case '<': high=Math.ceil(condition.value)-1; break;
    case '≤': high=Math.floor(condition.value); break;
    case '=': low=Math.max(low,condition.value); high=condition.value; break;
    case '≥': low=Math.max(low,Math.ceil(condition.value)); break;
    case '>': low=Math.max(low,Math.floor(condition.value)+1); break;
    default: return null;
  }
  if (low>high) return null;
  if (low===minimum && high===Infinity) return '';
  if (low===high) return 'Passenger range overlaps at '+low+' only.';
  if (high===Infinity) return 'Passenger range overlaps from '+low+' passengers.';
  return 'Passenger range overlaps from '+low+' to '+high+' passengers.';
}

function assignmentMatch(filter, tag) {
  if (tag.concept!==filter.concept) return null;
  const condition=tag.criterion;
  if (filter.kind && filter.kind!==condition?.kind) return null;
  if (filter.mode==='between') {
    if (!condition) return null;
    const withinStart=!filter.value || condition.value>=filter.value;
    const withinEnd=!filter.endDate || condition.value<=filter.endDate;
    return withinStart && withinEnd ? '' : null;
  }
  if (filter.value==='') return '';
  if (!condition) return null;
  if (filter.mode==='before') return condition.value<filter.value?'':null;
  if (filter.mode==='after') return condition.value>filter.value?'':null;
  if (filter.concept==='flag') return condition.values.includes(filter.value)?'':null;
  if (filter.concept==='published' && filter.mode==='from') return condition.value>=filter.value?'':null;
  const type=concepts[filter.concept].type;
  const value=type==='date' || type==='choice' ? filter.value : Number(filter.value);
  if (filter.concept==='passengers' && filter.mode==='atLeast') return passengerOverlap(value,condition);
  return valueMeets(value,condition)?'':null;
}

function matchingOptions(record, filter) {
  const matches=[];
  for (const tag of record.tags) {
    const note=assignmentMatch(filter,tag);
    if (note===null) continue;
    for (const occurrence of tag.occurrences || [{record:record.id,paths:tag.paths}]) {
      matches.push({filter,tag,note,...occurrence});
    }
  }
  return matches.sort((a,b)=>Number(Boolean(a.note))-Number(Boolean(b.note)));
}

function restrictPaths(allowed, match) {
  if (!match.paths?.length) return allowed;
  const previous=allowed.get(match.record);
  const paths=previous ? match.paths.filter(path=>previous.includes(path)) : match.paths;
  if (!paths.length) return null;
  return new Map(allowed).set(match.record,paths);
}

function chooseRequired(groups, index, allowed, chosen) {
  if (index===groups.length) return {chosen:[...chosen],allowed};
  for (const match of groups[index]) {
    const paths=restrictPaths(allowed,match);
    if (!paths) continue;
    chosen.push(match);
    const solution=chooseRequired(groups,index+1,paths,chosen);
    if (solution) return solution;
    chosen.pop();
  }
  return null;
}

function matchingAssignments(record, filters) {
  const required=filters.must.map(filter=>matchingOptions(record,filter));
  if (required.some(group=>!group.length)) return null;
  const alternatives=filters.any.map(filter=>matchingOptions(record,filter));
  const attempts=alternatives.length ? alternatives.flat().sort((a,b)=>Number(Boolean(a.note))-Number(Boolean(b.note))) : [null];
  for (const alternative of attempts) {
    const initial=alternative ? restrictPaths(new Map(),alternative) : new Map();
    const selected=chooseRequired(required,0,initial,[]);
    if (!selected) continue;
    const matching=alternatives.map(group=>group.find(match=>restrictPaths(selected.allowed,match))).filter(Boolean);
    return {required:selected.chosen,alternatives:matching};
  }
  return null;
}

function sourceResultRows(words, filters) {
  const rows=[];
  for (const record of sourceSearchRecords) {
    if (!words.every(word=>record.searchText.includes(word))) continue;
    const matches=matchingAssignments(record,filters);
    if (matches) rows.push({record,matches:[...matches.required,...matches.alternatives]});
  }
  return rows;
}

function recordGroups(words, filters) {
  const groups=new Map();
  for (const record of provisions) {
    if (!words.every(word=>searchText.get(record.id).includes(word))) continue;
    const matches=matchingAssignments(record,filters);
    if (!matches) continue;
    const {required,alternatives}=matches;
    const best=alternatives.find(match=>!match.note) || alternatives[0];
    const key=best?best.filter:record.topic;
    if (!groups.has(key)) groups.set(key,{label:best?filterLabel(best.filter):record.topic, documents:new Map(),size:0});
    const group=groups.get(key);
    if (!group.documents.has(record.doc)) group.documents.set(record.doc,[]);
    group.documents.get(record.doc).push({record,matches:[...required,...alternatives]});
    group.size++;
  }
  const keys=filters.any.length?filters.any.filter(key=>groups.has(key)):[...groups.keys()].sort();
  return keys.map(key=>{
    const group=groups.get(key);
    const documents=[...group.documents].sort(([a],[b])=>sourceDocuments[a].id.localeCompare(sourceDocuments[b].id));
    for (const [,rows] of documents) rows.sort((a,b)=>a.record.section-b.record.section || a.record.paragraph-b.record.paragraph);
    return {label:group.label,size:group.size,documents};
  });
}
