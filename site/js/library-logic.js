const libraryRules = sourceCatalog.logic;

function renderLogicMap(record, evidenceLink) {
  const map = libraryRules[record.doc]?.[record.passage];
  if (!map) return element('p', 'analysis-note', 'Logic mapping pending.');
  const body = element('div', 'logic-map');

  function phrase(item) {
    const link = evidenceLink(item.text, item.proof, 'Rule evidence', 'logic-phrase');
    link.lang = sourceDocuments[record.doc].language || 'nb';
    return link;
  }

  function line(block, depth, operator, content) {
    const row = element('div', 'rule-line');
    row.style.setProperty('--depth', depth);
    if (operator) row.append(element('strong', 'rule-operator', operator));
    if (content) row.append(typeof content === 'string' ? document.createTextNode(content) : content);
    block.append(row);
  }

  function condition(block, item, depth, operator) {
    if (!item.options) {
      line(block, depth, operator, phrase(item));
      return;
    }
    line(block, depth, operator, '(');
    item.options.forEach((option, i) => condition(block, option, depth + 1, i ? 'OR' : ''));
    line(block, depth, '', ')');
  }

  function branch(rule, classification) {
    const block = element('div', 'rule-block');
    if (classification) block.append(element('h4', 'classification-title', 'Classification rule'));
    rule.when.forEach((item, i) => condition(block, item, i ? 1 : 0, i ? 'AND' : 'IF'));
    (rule.unless || []).forEach((item, i) => condition(block, item, i ? 1 : 0, i ? 'AND' : 'UNLESS'));
    const operator = rule.thenNot ? 'THEN NOT' : 'THEN';
    const outcomes = rule.thenNot || rule.then;
    if (classification && outcomes.length === 1) {
      line(block, 0, operator, phrase(outcomes[0]));
    } else {
      line(block, 0, operator);
      outcomes.forEach((item, i) => line(block, 1, i ? 'AND' : '', phrase(item)));
    }
    for (const ref of rule.refs || []) line(block, 1, 'REF', phrase(ref));
    if (!classification && rule.when.length) {
      line(block, 0, 'ELSE');
      line(block, 1, '', map.rules.length === 1 ? 'Provision not triggered' : 'This branch is not triggered');
    }
    body.append(block);
  }

  for (const rule of map.rules) branch(rule, false);
  for (const rule of map.classifications || []) branch(rule, true);
  if (map.scope) {
    const scope = element('div', 'rule-scope');
    scope.append(element('strong', '', 'Applicable scope'));
    for (const ref of map.scope) scope.append(phrase(ref));
    body.append(scope);
  }
  return body;
}
