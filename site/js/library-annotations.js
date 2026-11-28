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

const passageSteps = {
  repairs: [
    ['Major work', [
      ['criterion', 'Større reparasjoner, endringer, ombygginger og utrustning i forbindelse med dette', 'workTypes'],
      ['obligation', 'skal oppfylle kravene til nytt skip', 'newShip'],
      ['connector', 'fastsatt i'],
      ['reference', '§ 8 andre ledd bokstav a', 'newShipRef']
    ]],
    ['Included changes', [
      ['definition', 'Dette omfatter enhver endring som vesentlig endrer et skips dimensjoner eller passasjerkapasitet eller vesentlig øker et skips levetid, og enhver ombygging av skip til passasjerskip', 'includedChanges']
    ]],
    ['Buoyancy exception', [
      ['subject', 'Endringer', 'buoyancy'],
      ['criterion', 'som utelukkende er ment å bedre evnen til å holde skipet flytende', 'buoyancy'],
      ['definition', 'skal ikke anses som større endringer', 'buoyancy']
    ]]
  ],
  small: [
    ['When both apply', [
      ['subject', 'Lukket skip', 'closed'],
      ['connector', 'med'],
      ['criterion', 'største lengde under 15 meter', 'loaSmall']
    ]],
    ['Required subdivision', [
      ['obligation', 'skal ha minst to vanntette skott', 'two']
    ]]
  ],
  large: [
    ['When both apply', [
      ['subject', 'Lukket skip', 'closedLarge'],
      ['connector', 'med'],
      ['criterion', 'største lengde 15 meter eller mer', 'loaLarge']
    ]],
    ['Required subdivision', [
      ['obligation', 'skal ha minst tre vanntette skott', 'three']
    ]],
    ['Additional positioning requirement', [
      ['connector', 'der'],
      ['subject', 'ett av skottene'],
      ['obligation', 'skal være et kollisjonsskott plassert minst 0,05 x L fra forre perpendikulær', 'collision']
    ]]
  ],
  scope: [
    ['Vessels covered', [
      ['scope', 'Forskriften gjelder for'],
      ['criterion', 'norske', 'national'],
      ['subject', 'lasteskip', 'national']
    ]],
    ['Both limits apply', [
      ['connector', 'med'],
      ['criterion', 'lengde (L) under 24 meter', 'regLength'],
      ['connector', 'med'],
      ['criterion', 'bruttotonnasje under 500', 'tonnage']
    ]]
  ],
  passengerScope: [
    ['Vessels covered', [
      ['scope', 'Denne forskriften gjelder for'],
      ['criterion', 'norske og utenlandske', 'flags'],
      ['subject', 'fartøy', 'flags']
    ]],
    ['Both limits apply', [
      ['connector', 'med'],
      ['criterion', 'største lengde under 24 meter', 'paxLoa'],
      ['connector', 'som'],
      ['criterion', 'fører 12 eller færre passasjerer', 'passengers']
    ]],
    ['Waters covered', [
      ['scope', 'i Norges territorialfarvann og på elver og innsjøer', 'waters'],
      ['scope', 'Forskriften gjelder også'],
      ['scope', 'i territorialfarvannet ved Svalbard', 'waters']
    ]]
  ],
  transition: [
    ['When both dates are met', [
      ['connector', 'For'],
      ['subject', 'skip'],
      ['connector', 'som har'],
      ['criterion', 'byggekontrakt inngått før 1. januar 2026', 'contract'],
      ['connector', 'og som er'],
      ['criterion', 'levert før 1. januar 2027', 'delivery']
    ]],
    ['Rules applicable at construction', [
      ['scope', 'gjelder'],
      ['reference', 'bestemmelsene som gjaldt for norske skip da skipet ble bygget']
    ]],
    ['Later amendments for existing ships', [
      ['scope', 'I tillegg gjelder'],
      ['reference', 'senere endringer med virkning for eksisterende skip'],
      ['connector', 'slik som bestemt i'],
      ['reference', 'tidligere gjeldende forskrifter'],
      ['connector', 'og i'],
      ['reference', 'denne forskriftens kapittel 15']
    ]],
    ['Alternative for a ship without a contract', [
      ['subject', 'Skip', 'keel'],
      ['criterion', 'uten byggekontrakt', 'keel'],
      ['obligation', 'skal være kjølstrukket eller på et tilsvarende byggetrinn', 'keel'],
      ['criterion', 'før 1. april 2026', 'keel']
    ]]
  ],
  transfer: [
    ['Vessels covered by the exclusion', [
      ['subject', 'fartøy'],
      ['connector', 'hvor'],
      ['criterion', 'personer om bord skal overføres mellom fartøyet og anlegg eller installasjoner for fornybar energiproduksjon til sjøs']
    ]],
    ['Meaning of renewable energy production', [
      ['definition', 'Med fornybar energiproduksjon menes produksjon av elektrisk energi ved utnytting av fornybare energiressurser'],
      ['definition', 'for eksempel vind, bølger og tidevann']
    ]]
  ]
};

function analyzePassage(passage) {
  const text = sourcePassages[passage].text;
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
  const steps = passageSteps[passage] || [];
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
