function term(text, proof) {
  return {text, proof};
}

function alternatives(...options) {
  return {options};
}

const cargoScopeReference = term('Virkeområde · § 1 første ledd', 'scope');
const libraryRules = {
  repairs: {
    scope: [term('Virkeområde · § 1 første ledd', 'repairScope'), term('Unntak · § 1 fjerde ledd', 'repairExclusions')],
    rules: [{
      when: [term('Passasjerskip', 'repairScope'), alternatives(
        term('Større reparasjon', 'workTypes'), term('Større endring', 'workTypes'),
        term('Større ombygging', 'workTypes'), term('Utrustning knyttet til ovennevnte', 'workTypes'))],
      then: [term('Oppfyll krav til nytt skip', 'newShip')],
      refs: [term('§ 8 andre ledd bokstav a', 'newShipRef')]
    }],
    classifications: [{
      when: [term('Endring utelukkende for å forbedre flyteevnen', 'buoyancy')],
      thenNot: [term('Større endring', 'buoyancy')]
    }, {
      when: [alternatives(term('Endring som vesentlig endrer skipets dimensjoner', 'includedChanges'),
        term('Endring som vesentlig endrer passasjerkapasiteten', 'includedChanges'),
        term('Endring som vesentlig øker skipets levetid', 'includedChanges'),
        term('Ombygging av skip til passasjerskip', 'includedChanges'))],
      then: [term('Omfattes av tredje ledd, med forbehold om unntaket for flyteevne', 'repairs')]
    }]
  },
  scope: {
    rules: [{
      when: [term('Norsk lasteskip', 'national'), term('Lengde (L) under 24 meter', 'regLength'),
        term('Bruttotonnasje under 500', 'tonnage')],
      then: [term('Omfattet av § 1 første ledd', 'scope')]
    }]
  },
  small: {
    scope: [cargoScopeReference],
    rules: [{
      when: [term('Lukket skip', 'closed'), term('Største lengde under 15 meter', 'loaSmall')],
      then: [term('Minst to vanntette skott', 'two')]
    }]
  },
  large: {
    scope: [cargoScopeReference],
    rules: [{
      when: [term('Lukket skip', 'closedLarge'), term('Største lengde 15 meter eller mer', 'loaLarge')],
      then: [term('Minst tre vanntette skott', 'three'),
        term('Ett av skottene skal være et kollisjonsskott plassert minst 0,05 x L fra forre perpendikulær', 'collision')]
    }]
  },
  transition: {
    scope: [cargoScopeReference],
    rules: [{
      when: [term('Byggekontrakt inngått før 1. januar 2026', 'contract'),
        term('Skipet levert før 1. januar 2027', 'delivery')],
      then: [term('Bruk bestemmelsene som gjaldt for norske skip da skipet ble bygget', 'transition'),
        term('Ta med senere endringer med virkning for eksisterende skip', 'transition')],
      refs: [term('Tidligere gjeldende forskrifter og denne forskriftens kapittel 15', 'transition')]
    }, {
      when: [term('Skip uten byggekontrakt', 'keel')],
      then: [term('Skipet skal være kjølstrukket eller på et tilsvarende byggetrinn før 1. april 2026', 'keel')]
    }]
  },
  transfer: {
    rules: [{
      when: [term('Fra 1. januar 2026', 'force'),
        term('Personer om bord skal overføres mellom fartøyet og anlegg eller installasjoner for fornybar energiproduksjon til sjøs', 'transfer')],
      thenNot: [term('Omfattet av passasjerforskriften', 'excluding')],
      refs: [term('Endring av FOR-2020-01-14-63 · § 1 andre ledd bokstav c', 'target'),
        term('Passasjerforskriften · § 1 andre ledd', 'excluding'), term('Ikrafttredelse · § 157', 'force')]
    }],
    classifications: [{
      when: [term('Produksjon av elektrisk energi ved utnytting av fornybare energiressurser', 'transfer')],
      then: [term('Fornybar energiproduksjon, for eksempel vind, bølger og tidevann', 'transfer')]
    }]
  },
  passengerScope: {
    rules: [{
      when: [term('Norsk eller utenlandsk fartøy', 'flags'), term('Største lengde under 24 meter', 'paxLoa'),
        term('Fører 12 eller færre passasjerer', 'passengers'), alternatives(
          term('I Norges territorialfarvann', 'waters'), term('På elver eller innsjøer', 'waters'),
          term('I territorialfarvannet ved Svalbard', 'waters'))],
      then: [term('Omfattet av § 1 første ledd', 'passengerScope')]
    }]
  }
};
