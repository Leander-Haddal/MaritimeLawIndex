import {isAbsolute, relative, sep} from 'node:path';
import {pathToFileURL} from 'node:url';

const roles = {subject:'Subject',criterion:'Criterion',obligation:'Obligation',reference:'Reference',
  scope:'Scope',definition:'Definition',connector:'Connector',unmapped:'Unmapped'};
const kinds = {obligation:'Obligation',prohibition:'Prohibition',scope:'Scope',
  'scope-exclusion':'Scope exclusion',definition:'Definition'};
const encoded = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'};
const escape = value => String(value).replace(/[&<>"']/g, char => encoded[char]);

function inputLink(path, output) {
  const local = relative(output,path);
  return isAbsolute(local) ? pathToFileURL(path).href : local.split(sep).map(encodeURIComponent).join('/');
}

function list(items) {
  return items.length ? '<ul>'+items.map(item=>'<li>'+item+'</li>').join('')+'</ul>' : '';
}

function stats(summary) {
  return `${summary.units} text units · ${summary.ruleCandidates} rule candidates · `+
    `${summary.unmappedWords} of ${summary.words} words unmapped`;
}

function renderRule(rule) {
  const condition = rule.when;
  const when = condition ? `<dt>${{all:'All of',any:'Any of',verbatim:'Condition as written'}[condition.operator]}</dt>`+
    `<dd>${condition.terms.map(item=>`<div>${escape(item.text)}</div>`).join('')}</dd>` : '';
  return `<div class="rule"><strong>${escape(kinds[rule.kind])}</strong><dl>`+
    (rule.subject ? `<dt>Subject</dt><dd>${escape(rule.subject.text)}</dd>` : '')+when+
    `<dt>Wording</dt><dd>${escape(rule.then.text)}</dd></dl></div>`;
}

function renderAudit(audit) {
  if (!audit) return '';
  const outside = audit.manualEvidenceOutsideExcerpt;
  return `<h3>Current Library mapping</h3><p>${audit.manualRuleCount} rule branches and `+
    `${audit.manualClassificationCount} classification branches.</p>`+
    (outside.length ? '<p>Existing logic cites evidence beyond this excerpt.</p>'+list(outside.map(
      item=>`${escape(item.sourceId)} · ${escape(item.citation)} · p. ${item.page}<br>${escape(item.text)}`)) : '');
}

function renderUnit(unit, file, kind, index) {
  const pages = [...new Set(unit.locations.map(location=>location.page))];
  const links = pages.map(number=>`<a href="${escape(file+(kind==='text'?'':'#page='+number))}">`+
    `${kind==='text'?'Text page':'PDF page'} ${number}</a>`).join(' · ');
  const label = [unit.division,unit.citation,unit.title].filter(Boolean).join(' · ') || 'Unnumbered text';
  const semantic = unit.semantic.segments.map(({text,role}) => role in roles && role !== 'unmapped'
    ? `<mark data-role="${escape(role)}" title="${escape(roles[role])}">${escape(text)}</mark>` : escape(text)).join('');
  const warnings = list(unit.review.map(item=>escape(item.message)+(item.span ? ` <q>${escape(item.span.text)}</q>` : '')));
  const references = list(unit.logic.references.map(item=>escape(item.text)));
  const rules = unit.logic.rules.map(renderRule).join('') || '<p>No rule candidate for this text unit.</p>';
  return `<details class="unit" id="source-${index}-${unit.id}"><summary>${escape(label)}`+
    ` <small>${unit.logic.rules.length} rule candidates · ${unit.review.length} review notes</small></summary>`+
    `<div class="unit-content"><p>${links}</p>`+
    `<h3>Semantic map</h3><p>${unit.semantic.counts.unmapped || 0} of ${unit.semantic.total} words unmapped.</p>`+
    `<div class="transcript" lang="nb">${semantic}</div>`+
    `<h3>Logic map</h3>${rules}`+
    (references ? `<h3>Citations to resolve</h3>${references}` : '')+
    (warnings ? `<h3>Review notes</h3>${warnings}` : '')+renderAudit(unit.audit)+'</div></details>';
}

export function renderReport(report, output) {
  const documents = report.documents.map((doc,index) => {
    const file = inputLink(doc.path,output);
    const pageCount = doc.kind === 'catalog' ? `${doc.pages.length} sample pages of ${doc.pageCount}`
      : `${doc.pages.length} of ${doc.pageCount} pages processed`;
    return `<details class="document"${report.documents.length===1?' open':''}><summary>${escape(doc.name)} `+
      `<small>${escape(stats(doc.summary))}</small></summary><div class="document-content">`+
      `<p><a href="${escape(file)}">Open source</a> · ${pageCount}</p>${list(doc.review.map(escape))}`+
      doc.units.map(unit=>renderUnit(unit,file,doc.kind,index+1)).join('')+'</div></details>';
  }).join('');
  const errors = list(report.errors.map(item=>escape(item.path+' · '+item.message)));
  const legend = Object.entries(roles).map(([key,label])=>`<mark data-role="${key}">${label}</mark>`).join(' ');
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Draft law and semantic maps</title>
<style>
  :root{color-scheme:light;font:16px/1.55 system-ui,sans-serif;color:#182f3d;background:#f4f6f2}
  body{max-width:76rem;margin:0 auto;padding:clamp(1rem,4vw,3rem)}
  h1{font:600 clamp(1.65rem,4vw,2.8rem)/1.14 Georgia,serif;margin:0 0 .5rem}
  h3{font-size:1rem;margin:1.25rem 0 .3rem}p{margin:.4rem 0 .7rem}a{color:#185d55}
  .document,.unit{border:1px solid #cedbd4;border-radius:.35rem;background:#fff;margin-top:.6rem}
  summary{padding:.65rem .8rem;cursor:pointer;overflow-wrap:anywhere;font-weight:650}
  summary small{display:block;font-weight:400;color:#4f6467;margin-left:1.05rem}
  .document-content,.unit-content{padding:0 .8rem .85rem}.transcript{white-space:pre-wrap;overflow-wrap:anywhere}
  mark{color:inherit;border-radius:.15rem;padding:.02rem .08rem;background:#edece9}
  .legend{display:flex;gap:.4rem;flex-wrap:wrap;margin:1rem 0}
  [data-role=subject]{background:#dceefb}[data-role=criterion]{background:#fff0c5}
  [data-role=obligation]{background:#fae0d8}[data-role=reference]{background:#eee4fa}
  [data-role=scope]{background:#d9efe7}[data-role=definition]{background:#f0e3d6}
  [data-role=connector]{background:#e6eef0}.rule{border-left:3px solid #7ea99e;padding:.3rem .7rem;margin:.35rem 0}
  dl{display:grid;grid-template-columns:minmax(5rem,10rem) minmax(0,1fr);gap:.2rem .5rem;margin:.3rem 0}
  dt{font-weight:600}dd{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}q{overflow-wrap:anywhere}
</style>
<body><main><h1>Draft law and semantic maps</h1>
<p>${escape(stats(report.summary))}. Use these drafts to review source wording and prepare verified Library mappings.</p>
<div class="legend" aria-label="Semantic roles">${legend}</div>
${errors?'<h2>Files with errors</h2>'+errors:''}${documents}</main></body></html>\n`;
}
