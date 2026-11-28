function folded(value) {
  return value.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').trim();
}

function searchable(record) {
  const doc = sourceDocuments[record.doc];
  const terms = [record.title, record.topic, record.cite, doc.id, doc.title, doc.officialTitle, doc.year,
    doc.jurisdiction, sourceCountry(doc), sourcePassages[record.passage].text];
  for (const tag of record.tags) {
    terms.push(tag.label, tag.role, tag.origin || '', concepts[tag.concept].name, concepts[tag.concept].aliases);
    for (const id of tag.proofs) terms.push(sourcePassages[id].text);
  }
  return folded(terms.join(' '));
}

const searchText = new Map(provisions.map(record => [record.id, searchable(record)]));

function sourceTags(records) {
  const groups = new Map();
  for (const record of records) {
    for (const tag of record.tags) {
      const key = JSON.stringify([tag.concept, tag.label, tag.role, tag.criterion]);
      if (!groups.has(key)) groups.set(key, {tag, proofAssignments:new Map(), occurrences:[]});
      const {proofAssignments,occurrences} = groups.get(key);
      occurrences.push({record:record.id,paths:tag.paths});
      for (const proof of tag.proofs) {
        if (!proofAssignments.has(proof) || !tag.origin) proofAssignments.set(proof, tag);
      }
    }
  }
  return Array.from(groups.values(), ({tag, proofAssignments,occurrences}) => ({
    ...tag, proofs:[...proofAssignments.keys()], proofAssignments,occurrences
  }));
}

function buildSourceSearchRecords() {
  const bySource = Map.groupBy(provisions, record => record.doc);
  const documents = Object.entries(sourceDocuments).sort(([, a], [, b]) =>
    a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
  return documents.map(([doc, edition]) => {
    const records = bySource.get(doc) || [];
    const terms = [edition.id, edition.title, edition.officialTitle, edition.short, edition.authority,
      edition.category, edition.edition, edition.year, edition.published, edition.effective,
      edition.jurisdiction, sourceCountry(edition), ...records.map(record => searchText.get(record.id))];
    return {id:'source-'+doc, doc, tags:sourceTags(records), provisionCount:records.length,
      searchText:folded(terms.join(' '))};
  });
}

const sourceSearchRecords = buildSourceSearchRecords();
