function pdfPageLink(proof) {
  return sourceDocuments[proof.doc].pdf + '#page=' + proof.page;
}

function originalLink(proof, label) {
  const link = element('a', 'library-source-link', label);
  link.href = pdfPageLink(proof);
  link.target = '_blank';
  link.rel = 'noopener';
  return link;
}

function libraryExcerpt(proofKey, label) {
  const proof = sourcePassages[proofKey];
  const figure = element('figure', 'library-excerpt');
  const caption = element('figcaption', 'library-caption');
  caption.append(element('strong', '', label), originalLink(proof, 'Open PDF · p. ' + proof.page));
  const frame = element('div', 'proof-frame');
  const crop = croppedEvidence(proof, false);
  crop.querySelector('img').alt = proof.text;
  crop.lang = sourceDocuments[proof.doc].language || 'nb';
  frame.append(crop);
  figure.append(caption, frame, element('p', 'evidence-location',
    sourceDocuments[proof.doc].id + ' · ' + proof.citation));
  return figure;
}

function renderSemanticText(analysis, evidenceLink, language) {
  const transcript = element('p', 'semantic-text');
  transcript.lang = language;
  for (const part of analysis.segments) {
    const label = semanticRoles[part.role];
    if (!label) {
      transcript.append(part.text);
      continue;
    }
    const phrase = evidenceLink(part.text, part.proof, label, 'semantic-phrase role-' + part.role);
    phrase.setAttribute('aria-label', part.text + ' (' + label + ')');
    transcript.append(phrase);
  }
  return transcript;
}

function renderFileAnalysis(records, view) {
  const layout = element('div', 'analysis-layout');
  const semantic = view === 'semantic';
  const counts = {};
  const heading = element('div', 'analysis-heading');
  const coverage = records.length === 1 ? '1 mapped provision' : records.length + ' mapped provisions';
  heading.append(element('h2', '', semantic ? 'Semantic roles' : 'Logic map'), element('span', 'word-total', coverage));
  layout.append(heading);
  for (const record of records) {
    const article = element('article', 'library-passage');
    article.id = 'passage-' + record.id;
    const heading = element('h3', 'passage-heading');
    heading.append(element('span', 'library-cite', record.cite), document.createTextNode(record.title));
    const evidence = element('details', 'analysis-evidence');
    const content = element('div');
    const summary = element('summary', '', 'Source excerpt');
    evidence.append(summary, content);
    content.append(libraryExcerpt(record.passage, record.cite));
    function evidenceLink(text, proofKey, label, className) {
      const link = element('a', className, text);
      link.href = pdfPageLink(sourcePassages[proofKey]);
      link.title = label + ' · Show source excerpt';
      link.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        article.querySelector('[aria-current="true"]')?.removeAttribute('aria-current');
        link.setAttribute('aria-current', 'true');
        content.replaceChildren(libraryExcerpt(proofKey, label));
        evidence.open = true;
        if (evidence.getBoundingClientRect().bottom > window.innerHeight) evidence.scrollIntoView({block:'nearest'});
      });
      return link;
    }
    article.append(heading);
    if (semantic) {
      const analysis = analyzePassage(record.passage);
      for (const [role, count] of Object.entries(analysis.counts)) counts[role] = (counts[role] || 0) + count;
      article.append(renderSemanticText(analysis, evidenceLink, sourceDocuments[record.doc].language || 'nb'));
    } else {
      article.append(renderLogicMap(record, evidenceLink));
    }
    const tags = element('div', 'tags provision-metadata');
    tags.setAttribute('aria-label', 'Provision metadata tags');
    for (const tag of record.tags.filter(tag => concepts[tag.concept].sourceField)) {
      tags.append(evidenceLink(tag.label, tag.proofs[0], tag.label, 'tag'));
    }
    article.append(tags, evidence);
    layout.append(article);
  }
  if (semantic) {
    const legend = element('ul', 'semantic-legend');
    legend.setAttribute('aria-label', 'Word count by role across mapped passages');
    for (const [role, label] of Object.entries(semanticRoles)) {
      if (!counts[role]) continue;
      const item = element('li', 'role-' + role);
      item.append(element('i', 'role-dot'), document.createTextNode(label), element('strong', '', String(counts[role])));
      legend.append(item);
    }
    const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
    heading.querySelector('.word-total').textContent = total + ' words in ' + coverage;
    heading.after(legend);
  }
  return layout;
}
