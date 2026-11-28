const sectionHeading = /^\s*§\s*(\d+(?:[-–]\d+)*\s*[a-zæøå]?)\s*(?:\.\s*(.*)|$)$/iu;
const divisionHeading = /^\s*(?:[Kk]apittel\s+\d+.*|[IVXLCDM]{1,8})\s*$/u;
const paragraphMarker = /^\s*\((\d+)\)(?=\s|$)/u;
const listMarker = /^\s*(?:[a-zæøå][.)]|[-–•])\s+/u;
const amendmentInstruction = /^\s*(?:i\s+)?(?:§\s*\d|(?:ny(?:tt)?\s+)?bokstav\s+[a-zæøå]).*\b(?:skal\s+lyde|oppheves|blir|gjøres følgende endringer)\b/iu;
const amendmentHeading = /\bendringer?\s+(?:i|av)\s+andre\s+(?:lover|forskrifter)\b/iu;

export function sourceLines({number, text}) {
  let offset = 0;
  return text.split('\n').map((value, index) => {
    const line = {page:number, line:index+1, pageStart:offset, pageEnd:offset+value.length, text:value};
    offset += value.length + 1;
    return line;
  });
}

function pageFurniture(line, kind) {
  const text = line.text.trim();
  return kind === 'pdf' && ((line.line <= 3 && text === String(line.page)) ||
    /^For ev\. rettelser se nederst i den elektroniske versjonen:\s*https:\/\/lovdata\.no\//iu.test(text));
}

function assemble(lines) {
  let offset = 0;
  const locations = lines.map(({text, ...location}) => {
    const span = {...location, start:offset, end:offset+text.length};
    offset += text.length + 1;
    return span;
  });
  return {text:lines.map(line => line.text).join('\n'), locations};
}

export function sectionLaw(source) {
  const units = [];
  const headings = [];
  const ignoredFurniture = [];
  const hasSectionHeading = source.pages.some(page => page.text.split('\n').some(line => sectionHeading.test(line)));
  const isAmendment = /^\s*forskrift om endring(?:er)?\s+(?:i|av)\b/imu.test(source.pages[0]?.text || '');
  let division = null;
  let section = null;
  let amendment = null;
  let current = null;

  function flush() {
    if (current?.lines.length) {
      const {lines, ...unit} = current;
      const context = [...unit.context];
      if (lines.some(line => listMarker.test(line.text))) context.push('list');
      units.push({...unit, context, ...assemble(lines)});
    }
    current = null;
  }

  function begin(kind, paragraph = null) {
    const citation = section ? section.citation + (paragraph ? '(' + paragraph + ')' : '')
      : amendment ? amendment.text.trim() : null;
    const context = [];
    if (isAmendment || amendment || amendmentHeading.test(division || '') || amendmentHeading.test(section?.title || '')) {
      context.push('amendment');
    }
    if (kind === 'unlocated') context.push('unlocated');
    current = {kind, citation, title:section?.title || null, division, amendment:amendment?.text.trim() || null,
      context, lines:[]};
  }

  for (const page of source.pages) {
    if (!page.text.trim()) flush();
    for (const line of sourceLines(page)) {
      if (!line.text.trim()) continue;
      if (pageFurniture(line,source.kind)) {
        ignoredFurniture.push(line);
        continue;
      }
      if (divisionHeading.test(line.text)) {
        flush();
        division = line.text.trim();
        section = null;
        amendment = null;
        headings.push({kind:'division', ...line});
        continue;
      }
      if (amendmentInstruction.test(line.text)) {
        flush();
        section = null;
        amendment = line;
        begin('amendment-instruction');
        current.lines.push(line);
        continue;
      }
      const heading = line.text.match(sectionHeading);
      if (heading) {
        flush();
        section = {citation:'§ '+heading[1].trim(), title:heading[2]?.trim() || null};
        headings.push({kind:'section', ...section, ...line});
        continue;
      }
      const paragraph = line.text.match(paragraphMarker);
      if (paragraph && (section || amendment)) {
        flush();
        begin('paragraph',paragraph[1]);
      }
      if (!current) begin(section ? 'section' : amendment ? 'amendment-text'
        : hasSectionHeading || source.kind === 'pdf' ? 'unlocated' : 'excerpt');
      current.lines.push(line);
    }
  }
  flush();
  return {units, headings, ignoredFurniture};
}
