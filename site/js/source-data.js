const sourceCountryNames = new Intl.DisplayNames('en', {type:'region'});

function sourceRegion(doc) {
  return doc.libraryRegion || 'Unassigned region';
}

function sourceCountry(doc) {
  return doc.country || sourceCountryNames.of(doc.jurisdiction || 'ZZ');
}

const sourceIndexLevels = [
  ['region', sourceRegion],
  ['country', sourceCountry],
  ['authority', doc => doc.authority],
  ['category', doc => doc.category],
  ['title', doc => doc.title]
];

const sourceDocuments = sourceCatalog.documents;
const sourcePassages = sourceCatalog.passages;

function sourceImagePath(proof) {
  const image = proof.image || proof.doc + '-' + proof.page + '.webp';
  return sourceDocuments[proof.doc].assetFolder + '/evidence/' + encodeURIComponent(image);
}
