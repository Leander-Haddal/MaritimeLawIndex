const concepts = sourceCatalog.concepts;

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

const provisions = sourceCatalog.provisions.map(withEditionTags);
