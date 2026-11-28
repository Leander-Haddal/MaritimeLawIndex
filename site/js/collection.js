const concepts = {
  issuer: {name:'Issuer', aliases:'issuing authority issued by issuer myndighet', type:'choice', sourceField:'authority'},
  published: {name:'Publication date', aliases:'published publication date date of publication gazette kunngjort', type:'date', sourceField:'published'},
  effectiveFrom: {name:'Effective from', aliases:'effective from start date commencement entry into force ikrafttredelse', type:'date', sourceField:'effective'},
  length: {name:'Length', aliases:'length lenght overall regulatory length LOA L metres meter lengde største lengde lengderegler dimensions', type:'length'},
  closed: {name:'Closed ship', aliases:'closed vessel lukket skip'},
  bulkhead: {name:'Watertight bulkheads', aliases:'bulkhead subdivision watertight skott vanntette watertight subdivision'},
  collision: {name:'Collision bulkhead', aliases:'collision bulkhead placement kollisjonsskott'},
  flag: {name:'Flag state', aliases:'flag Norway Norwegian foreign utenlandske norske registration', type:'flag'},
  cargo: {name:'Cargo ship', aliases:'cargo ship lasteskip vessel type'},
  gt: {name:'Gross tonnage', aliases:'gross tonnage bruttotonnasje GT', type:'number', unit:'GT'},
  passengers: {name:'Passengers', aliases:'passengers carrying capacity passasjerer', type:'number', unit:'passengers'},
  waters: {name:'Norwegian waters', aliases:'visiting coastal territory port territorialfarvann Svalbard rivers lakes'},
  contract: {name:'Build contract', aliases:'construction shipbuilding contract byggekontrakt', type:'date'},
  delivery: {name:'Delivery date', aliases:'built construction delivered levert', type:'date'},
  keel: {name:'Keel laying', aliases:'keel construction date kjølstrukket'},
  transfer: {name:'Offshore transfer', aliases:'renewable energy offshore exclusion transfers wind waves'},
  amendment: {name:'Amendment', aliases:'amends reference passenger regulation changes'},
  commencement: {name:'Entry into force', aliases:'effective year start date commencement ikrafttredelse 2026', type:'year'}
};

function assignment(concept, label, role, proofs, criterion) {
  return {concept, label, role, proofs: Array.isArray(proofs) ? proofs : [proofs], criterion};
}

const editionConcepts = Object.entries(concepts).filter(([, def]) => def.sourceField);

function withEditionTags(record) {
  const doc = sourceDocuments[record.doc];
  const tags = [...(record.tags || [])];
  for (const [concept, def] of editionConcepts) {
    if (tags.some(tag => tag.concept === concept)) continue;
    const value = doc[def.sourceField];
    const proof = doc.tagEvidence?.[def.sourceField];
    if (!value || !sourcePassages[proof]) continue;
    const tag = assignment(concept, def.name + ' · ' + value, 'Source metadata', proof, {op:'=', value});
    tags.push({...tag, origin:'Inherited from source edition ' + doc.id});
  }
  return {...record, tags};
}

const regulatoryLength = assignment('length','Regulatory length < 24 m','Condition','regLength',{kind:'L',op:'<',value:24});
const nationalFlag = assignment('flag','Norwegian flag','Scope','national',{values:['NO']});
const cargoType = assignment('cargo','Cargo ship','Subject','national');
const tonnage = assignment('gt','Gross tonnage < 500','Condition','tonnage',{op:'<',value:500});
const inheritedScope = [nationalFlag, regulatoryLength, tonnage, cargoType].map(tag=>({...tag, origin:'Inherited from § 1(1)'}));

const provisions = [
  {id:'major-repairs', doc:'repairs', section:1, paragraph:3, cite:'Del I · § 1(3)',
    title:'Major repairs and conversions of passenger ships', topic:'Construction', passage:'repairs'},
  {id:'subdivision', doc:'cargo', section:58, paragraph:1, cite:'§ 58(1)', title:'Watertight subdivision', topic:'Construction', passage:'small',
    tags:[
      assignment('length','LOA < 15 m','Condition','loaSmall',{kind:'LOA',op:'<',value:15}),
      assignment('closed','Closed ship','Subject','closed'),
      assignment('bulkhead','Watertight bulkheads','Requirement','two'),
      ...inheritedScope
    ]},
  {id:'passenger-scope', doc:'passenger', section:1, paragraph:1, cite:'§ 1(1)', title:'Passenger vessels in Norwegian waters', topic:'Scope of application', passage:'passengerScope',
    tags:[
      assignment('waters','Norwegian waters','Territorial scope','waters'),
      assignment('passengers','Up to 12 passengers','Condition','passengers',{op:'≤',value:12}),
      assignment('flag','Norwegian & foreign flags','Scope','flags',{values:['NO','foreign']}),
      assignment('length','LOA < 24 m','Condition','paxLoa',{kind:'LOA',op:'<',value:24})
    ]},
  {id:'construction', doc:'cargo', section:9, paragraph:1, cite:'§ 9(1)', title:'Construction dates and transitional rules', topic:'Transitional provisions', passage:'transition',
    tags:[
      assignment('contract','Build contract','Condition','contract',{op:'<',value:'2026-01-01'}),
      assignment('delivery','Delivery date','Condition','delivery',{op:'<',value:'2027-01-01'}),
      assignment('keel','Keel laying','Alternative condition','keel'),
      ...inheritedScope
    ]},
  {id:'collision', doc:'cargo', section:58, paragraph:2, cite:'§ 58(2)', title:'Collision bulkheads and their position', topic:'Construction', passage:'large',
    tags:[
      assignment('length','LOA ≥ 15 m','Condition','loaLarge',{kind:'LOA',op:'≥',value:15}),
      assignment('collision','Collision bulkhead','Requirement','collision'),
      assignment('bulkhead','Watertight bulkheads','Requirement','three'),
      assignment('closed','Closed ship','Subject','closedLarge'),
      ...inheritedScope
    ]},
  {id:'cargo-scope', doc:'cargo', section:1, paragraph:1, cite:'§ 1(1)', title:'Scope of the small cargo ship regulation', topic:'Scope of application', passage:'scope',
    tags:[regulatoryLength, nationalFlag, tonnage, cargoType]},
  {id:'offshore', doc:'cargo', section:158, paragraph:5, cite:'§ 158(5)', title:'Offshore transfers to renewable-energy installations', topic:'Amendments', passage:'transfer',
    tags:[
      assignment('transfer','Offshore transfer','Exclusion',['transfer','target','excluding','force']),
      assignment('amendment','Amends passenger regulation','Reference','target'),
      assignment('commencement','In force from 2026','Commencement','force',{op:'=',value:2026})
    ]}
].map(withEditionTags);
