import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const read = file => readFileSync(new URL('../site/js/'+file,import.meta.url),'utf8');
const authority = 'Test maritime authority';
const dateFormat = new Intl.DateTimeFormat('nb-NO', {dateStyle:'long', timeZone:'UTC'});
const fixtureDocuments = {}, fixturePassages = {};
for (const [key, published, effective] of [
  ['repairs','2021-11-02','2021-09-19'], ['cargo','2025-12-18','2026-01-01'], ['passenger','2020-01-24','2020-02-01']
]) {
  const doc = {id:'FIXTURE-'+key, title:'Example '+key, jurisdiction:'NO', authority, published, effective,
    year:Number(published.slice(0,4)), pages:1, tagEvidence:{}};
  for (const field of ['authority','published','effective']) {
    const proof = key+'-'+field;
    doc.tagEvidence[field] = proof;
    fixturePassages[proof] = {doc:key,page:1,boxes:[[0,0,1,1]],
      text:field==='authority' ? doc[field] : dateFormat.format(new Date(doc[field]))};
  }
  fixtureDocuments[key] = doc;
}
const tag = (concept,label,proof,criterion) => ({concept,label,role:'Condition',proofs:[proof],criterion});
const flag = tag('flag','Norwegian flag','national',{values:['NO']});
const length = tag('length','Regulatory length < 24 m','regulatory',{kind:'L',op:'<',value:24});
const inherited = [flag,length].map(item => ({...item,origin:'Inherited fixture scope'}));
function fixture(id,doc,section,topic,title,tags=[]) {
  fixturePassages[id] = {doc,text:title};
  for (const item of tags) {
    for (const proof of item.proofs) fixturePassages[proof] ??= {doc,text:item.label};
  }
  return {id,doc,section,paragraph:1,topic,title,cite:'§ '+section,passage:id,tags};
}
const fixtureProvisions = [
  fixture('major-repairs','repairs',1,'Construction','Example inspection renewal'),
  fixture('subdivision','cargo',11,'Construction','Watertight deck',[
    tag('length','LOA < 15 m','lower',{kind:'LOA',op:'<',value:15}), tag('closed','Closed ship','closed-a'),
    tag('bulkhead','Watertight bulkheads','two'), ...inherited
  ]),
  fixture('collision','cargo',12,'Construction','Collision screen',[
    tag('length','LOA ≥ 15 m','higher',{kind:'LOA',op:'≥',value:15}), tag('closed','Closed ship','closed-b'),
    tag('bulkhead','Watertight bulkheads','three'), ...inherited
  ]),
  fixture('construction','cargo',7,'Transition','Example delivery',inherited),
  fixture('cargo-scope','cargo',1,'Scope of application','Example deck scope',[flag,length]),
  fixture('offshore','cargo',15,'Amendments','Renewable-energy transfer',[tag('transfer','Offshore transfer','transfer')]),
  fixture('passenger-scope','passenger',1,'Scope of application','Example passenger scope',[
    tag('waters','Norwegian waters','waters'), tag('flag','Norwegian and foreign flags','flags',{values:['NO','foreign']}),
    tag('passengers','Up to 12 passengers','limit',{op:'≤',value:12}),
    tag('length','Passenger LOA < 24 m','route-length',{kind:'LOA',op:'<',value:24})
  ])
];
const source = [read('source-catalog.js'),read('source-data.js'),read('collection.js').split(/\nconst provisions = /)[0],`
  for (const key of Object.keys(sourceDocuments)) delete sourceDocuments[key];
  for (const key of Object.keys(sourcePassages)) delete sourcePassages[key];
  Object.assign(sourceDocuments, fixtureDocuments);
  Object.assign(sourcePassages, fixturePassages);
  const provisions = fixtureProvisions.map(withEditionTags);
`,read('search-index.js'),read('vessel-filters.js')].join('\n');
const {recordGroups,sourceResultRows,newFilter,moveFilter,provisions,sourceDocuments,sourcePassages,withEditionTags,
  matchingAssignments,sourceTags}=runInNewContext(source+`
  ({recordGroups,sourceResultRows,newFilter,moveFilter,provisions,sourceDocuments,sourcePassages,withEditionTags,
    matchingAssignments,sourceTags})
`,{fixtureDocuments,fixturePassages,fixtureProvisions});

function matches(must=[],any=[],words=[]) {
  const groups=recordGroups(words,{must,any});
  return Array.from(groups,group=>({
    section:group.label,
    records:Array.from(group.documents).flatMap(([,rows])=>Array.from(rows,row=>row.record.id))
  }));
}

test('a Norwegian flag plus three alternatives produces one ordered entry per matching paragraph',()=>{
  const must=[newFilter('flag','NO')];
  const any=[newFilter('closed'),newFilter('passengers','12','atLeast'),newFilter('waters')];
  assert.deepEqual(matches(must,any),[
    {section:'Closed ship',records:['subdivision','collision']},
    {section:'Norwegian waters',records:['passenger-scope']}
  ]);
  assert.deepEqual(matches([newFilter('flag','foreign')],any),[
    {section:'Norwegian waters',records:['passenger-scope']}
  ]);
});

test('the 12+ passenger filter includes only the common boundary of a source capped at 12',()=>{
  const atLeast=newFilter('passengers','12','atLeast');
  const rows=recordGroups([],{must:[],any:[atLeast]})[0].documents[0][1];
  assert.equal(rows[0].matches[0].note,'Passenger range overlaps at 12 only.');
  assert.deepEqual(matches([],[newFilter('passengers','13','atLeast')]),[]);
  assert.deepEqual(matches([newFilter('passengers','12')],[]),[
    {section:'Scope of application',records:['passenger-scope']}
  ]);
});

test('empty groups allow all records, required tags compose with wording and a defined length',()=>{
  assert.equal(matches().flatMap(group=>group.records).length,7);
  assert.deepEqual(matches([newFilter('closed'),newFilter('length','15','exact','LOA')],[],['collision']),[
    {section:'Construction',records:['collision']}
  ]);
});

test('source search combines provision text and tag assignments within each edition',()=>{
  const must=[newFilter('closed'),newFilter('transfer')];
  const any=[newFilter('waters'),newFilter('length','15','exact','LOA')];
  const words=['watertight','renewable-energy'];
  assert.deepEqual(matches(must,any),[]);
  const rows=sourceResultRows(words,{must,any});
  assert.deepEqual(Array.from(rows,row=>row.record.doc),['cargo']);
  assert.deepEqual(Array.from(rows[0].matches,match=>match.tag.label),
    ['Closed ship','Offshore transfer','LOA ≥ 15 m']);
  assert.equal(sourceResultRows([],{must:[newFilter('transfer'),newFilter('waters')],any:[]}).length,0);
  assert.equal(sourceResultRows([],{must,any:[newFilter('waters')]}).length,0);
});

test('source tags include all provision assignments and retain distinct supporting passages',()=>{
  const rows=sourceResultRows([],{must:[],any:[]});
  assert.deepEqual(Array.from(rows,row=>row.record.doc).sort(),Object.keys(sourceDocuments).sort());
  const cargo=rows.find(row=>row.record.doc==='cargo').record;
  const cargoProvisions=provisions.filter(record=>record.doc==='cargo');
  assert.equal(cargo.provisionCount,cargoProvisions.length);
  const tagKey=tag=>JSON.stringify([tag.concept,tag.label,tag.role,tag.criterion]);
  const tags=new Map(cargo.tags.map(tag=>[tagKey(tag),tag]));
  assert.equal(tags.size,cargo.tags.length);
  for (const tag of cargoProvisions.flatMap(record=>record.tags)) {
    const combined=tags.get(tagKey(tag));
    for (const proof of tag.proofs) assert.ok(combined.proofs.includes(proof),tag.label);
  }
  const bulkheads=cargo.tags.find(tag=>tag.concept==='bulkhead');
  assert.deepEqual(Array.from(bulkheads.proofs),['two','three']);
  const flag=cargo.tags.find(tag=>tag.concept==='flag');
  assert.equal(flag.proofAssignments.get('national').origin,undefined);
});

test('must and any filters use a compatible rule branch within each provision',()=>{
  const first = {id:'fixture-a',tags:[
    {...tag('paperCharts','Paper option','paper'),paths:['1']},
    {...tag('ecdis','Electronic option','ecdis'),paths:['2']},
    {...tag('amendment','Shared outcome','outcome'),paths:['1','2']}
  ]};
  const second = {id:'fixture-b',tags:[{...tag('ecdis','Electronic option','other'),paths:['1']}]};
  const paper = newFilter('paperCharts'), electronic = newFilter('ecdis'), outcome = newFilter('amendment');
  assert.equal(matchingAssignments(first,{must:[paper,electronic],any:[]}),null);
  assert.equal(matchingAssignments(first,{must:[paper],any:[electronic]}),null);
  assert.equal(matchingAssignments(first,{must:[paper],any:[electronic,outcome]}).alternatives[0].tag.label,'Shared outcome');
  const source = {id:'fixture-source',tags:sourceTags([first,second])};
  const matched = matchingAssignments(source,{must:[paper,electronic],any:[]});
  assert.deepEqual(Array.from(matched.required,assignment=>assignment.record),['fixture-a','fixture-b']);
});

test('issuer, publication and effective-date tags are backed by source evidence', () => {
  for (const record of provisions) {
    const doc = sourceDocuments[record.doc];
    for (const [concept, field] of Object.entries({issuer:'authority', published:'published', effectiveFrom:'effective'})) {
      const tags = record.tags.filter(tag => tag.concept === concept);
      assert.equal(tags.length, 1, record.id + ' ' + concept);
      const [tag] = tags;
      const value = tag.criterion.value;
      assert.equal(tag.criterion.op, '=');
      assert.ok(value && tag.proofs.length);
      if (tag.origin === 'Inherited from source edition ' + doc.id) assert.equal(value, doc[field]);
      const proof = sourcePassages[tag.proofs[0]];
      const wording = concept === 'issuer' ? value : dateFormat.format(new Date(value));
      assert.ok(proof.text.includes(wording), proof.text);
      assert.ok(proof.boxes.length && proof.page >= 1 && proof.page <= sourceDocuments[proof.doc].pages);
    }
  }
});

test('edition filters match exact fields and a provision-specific effective date takes precedence', () => {
  const issuer = newFilter('issuer', authority);
  const effective = newFilter('effectiveFrom', '2021-09-19');
  assert.deepEqual(matches([issuer, effective], [newFilter('published', '2021-11-02')]).flatMap(g => g.records), ['major-repairs']);
  assert.deepEqual(matches([newFilter('published', '2021-09-19','exact')]), []);
  const record = provisions.find(item => item.id === 'offshore');
  const override = {...record.tags.find(tag => tag.concept === 'effectiveFrom'), criterion:{op:'=', value:'2030-01-01'}};
  const mapped = withEditionTags({...record, tags:[override]});
  const dates = mapped.tags.filter(tag => tag.concept === 'effectiveFrom');
  assert.equal(dates.length, 1);
  assert.equal(dates[0], override);
});

test('Published from includes the selected day and later publications', () => {
  const ids = day => matches([newFilter('published', day)]).flatMap(group => group.records);
  assert.equal(ids('2021-11-02').length, 6);
  assert.ok(ids('2021-11-02').includes('major-repairs'));
  assert.ok(!ids('2021-11-03').includes('major-repairs'));
  assert.equal(ids('2025-12-18').length, 5);
  assert.equal(ids('2025-12-19').length, 0);
});

test('effective-date comparisons exclude the cutoff for before and after and include both range endpoints', () => {
  const ids = (mode, value, endDate='') => matches([{...newFilter('effectiveFrom', value, mode), endDate}])
    .flatMap(group => group.records).sort();
  const first = '2020-02-01', middle = '2021-09-19', last = '2026-01-01';
  assert.deepEqual(ids('before', middle), ['passenger-scope']);
  assert.deepEqual(ids('after', middle), ['cargo-scope','collision','construction','offshore','subdivision']);
  assert.deepEqual(ids('between', first, middle), ['major-repairs','passenger-scope']);
  assert.deepEqual(ids('between', middle, middle), ['major-repairs']);
  assert.deepEqual(ids('between', '', first), ['passenger-scope']);
  assert.deepEqual(ids('between', last), ids('after', middle));
  assert.equal(ids('between', '').length, 7);
  assert.deepEqual(ids('between', last, middle), []);
});

test('regulatory length and length overall independently match their own source conditions',()=>{
  const overall=newFilter('length','','exact','LOA');
  const regulatory=newFilter('length','','exact','L');
  const ids=()=>matches([overall,regulatory]).flatMap(group=>group.records);
  assert.deepEqual(ids(),['subdivision','collision']);
  regulatory.value='23.99';
  overall.value='14.99';
  assert.deepEqual(ids(),['subdivision']);
  overall.value='15';
  assert.deepEqual(ids(),['collision']);
  regulatory.value='24';
  assert.deepEqual(ids(),[]);
});

test('moving and reordering keeps each tag value and uses its new group in the search',()=>{
  const closed=newFilter('closed'),waters=newFilter('waters');
  const overall=newFilter('length','15','exact','LOA');
  const groups={must:[closed,waters],any:[overall]};
  const ids=()=>matches(groups.must,groups.any).flatMap(group=>group.records);
  assert.deepEqual(ids(),[]);
  moveFilter(groups,'must','any',waters,overall);
  moveFilter(groups,'must','any',closed);
  assert.deepEqual(groups.any,[waters,overall,closed]);
  assert.deepEqual(ids(),['passenger-scope','collision','subdivision']);
  moveFilter(groups,'any','any',closed,overall);
  assert.deepEqual(groups.any,[waters,closed,overall]);
  assert.deepEqual(ids(),['passenger-scope','subdivision','collision']);
  const copy=newFilter('length','15','exact','LOA');
  groups.must.push(copy);
  moveFilter(groups,'any','must',overall);
  assert.deepEqual(groups.must,[copy,overall]);
  moveFilter(groups,'must','must',overall,copy);
  assert.equal(groups.must[0],overall);
  assert.equal(groups.must[1],copy);
  assert.deepEqual(ids(),['passenger-scope','collision']);
});
