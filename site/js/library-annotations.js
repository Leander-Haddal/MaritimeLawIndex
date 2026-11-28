const semanticRoles = {
  subject: 'Subject',
  criterion: 'Criterion',
  obligation: 'Obligation',
  reference: 'Reference',
  scope: 'Scope',
  definition: 'Definition',
  connector: 'Connector',
  unmapped: 'Unmapped'
};

const passageSteps = sourceCatalog.semantic;

function analyzePassage(passage) {
  const {doc, text} = sourcePassages[passage];
  const segments = [];
  const counts = {};
  let cursor = 0;

  function append(value, role, step, proof) {
    if (!value) return;
    const words = value.match(/[\p{L}\p{N}]+(?:[,.]\p{N}+)*/gu) || [];
    if (words.length && role !== 'marker') {
      role = role || 'unmapped';
      counts[role] = (counts[role] || 0) + words.length;
    }
    segments.push({text:value, role, step, proof:proof || passage});
  }

  const marker = text.match(/^(?:\(\d+\)|[a-z]\.)\s*/u);
  if (marker) {
    append(marker[0], 'marker');
    cursor = marker[0].length;
  }
  const steps = passageSteps[doc]?.[passage] || [];
  for (const [step, phrases] of steps) {
    for (const [role, phrase, proof] of phrases) {
      const start = text.indexOf(phrase, cursor);
      if (start < 0) throw new Error('Cannot locate source phrase in ' + passage + ': ' + phrase);
      append(text.slice(cursor, start));
      append(phrase, role, step, proof);
      cursor = start + phrase.length;
    }
  }
  append(text.slice(cursor));
  return {steps, segments, counts, total:Object.values(counts).reduce((sum, n) => sum + n, 0)};
}
