import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const files=['source-data.js','collection.js','vessel-filters.js'];
const source=files.map(file=>readFileSync(new URL('../site/js/'+file,import.meta.url),'utf8')).join('\n');
const {recordGroups,newFilter,moveFilter,provisions,sourceDocuments,sourcePassages,withEditionTags}=runInNewContext(source+`
  const searchText=new Map(provisions.map(record=>[record.id,record.title.toLowerCase()]));
  ({recordGroups,newFilter,moveFilter,provisions,sourceDocuments,sourcePassages,withEditionTags})
`);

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

test('issuer, publication and effective-date tags are backed by source evidence', () => {
  const dateFormat = new Intl.DateTimeFormat('nb-NO', {dateStyle:'long', timeZone:'UTC'});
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
      assert.ok(existsSync(new URL('../site/assets/' + (proof.image || proof.doc + '-' + proof.page + '.webp'), import.meta.url)));
    }
  }
});

test('edition filters match exact fields and a provision-specific effective date takes precedence', () => {
  const issuer = newFilter('issuer', 'Sjøfartsdirektoratet');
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
