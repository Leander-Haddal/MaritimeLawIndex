const sourceDocuments = {
  "repairs": {
    "jurisdiction": "NO",
    "id": "FOR-2021-09-15-3116",
    "officialTitle": "Forskrift om endring i flere forskrifter til skipssikkerhetsloven blant annet som følge av endringer i direktiv 2009/45/EF om innenriks passasjerskip og behov for endring av reglene om bunntilsyn for lasteskip",
    "authority": "Sjøfartsdirektoratet",
    "category": "Amendments",
    "edition": "2021 amendment · PDF version of 16 December 2021",
    "title": "Domestic passenger ships and cargo ship bottom inspections",
    "short": "Passenger ship amendments",
    "year": 2021,
    "pdf": "pdf/2021-09-15-3116.pdf",
    "publisher": "https://lovdata.no/static/lovtidend/ltavd1/2021/sf-20210915-3116.pdf",
    "sha256": "68b38e2b05a38c1e6b9bc769e302dc1b0a2e99a1ce8418fa43826438ecde9db4",
    "pages": 254,
    "published": "2021-11-02",
    "tagEvidence": {"authority":"repairsIssuer", "published":"repairsPublished", "effective":"repairsEffective"},
    "effective": "2021-09-19"
  },
  "cargo": {
    "jurisdiction": "NO",
    "id": "FOR-2025-12-16-2652",
    "officialTitle": "Forskrift om bygging, utrustning og tilsyn av mindre lasteskip",
    "authority": "Sjøfartsdirektoratet",
    "category": "Regulations",
    "edition": "2025 regulation · as issued",
    "title": "Construction and supervision of small cargo ships",
    "short": "Small cargo ships",
    "year": 2025,
    "pdf": "pdf/2025-12-16-2652.pdf",
    "publisher": "https://lovdata.no/static/lovtidend/ltavd1/2025/sf-20251216-2652.pdf",
    "sha256": "eedab4c406938f78c498e550d9dbac90def6c8ad8de1b3bdea858135dd1da9a7",
    "pages": 52,
    "published": "2025-12-18",
    "tagEvidence": {"authority":"cargoIssuer", "published":"cargoPublished", "effective":"force"},
    "effective": "2026-01-01"
  },
  "passenger": {
    "jurisdiction": "NO",
    "id": "FOR-2020-01-14-63",
    "officialTitle": "Forskrift om fartøy under 24 meter som fører 12 eller færre passasjerer",
    "authority": "Sjøfartsdirektoratet",
    "category": "Regulations",
    "edition": "2020 regulation · as issued",
    "title": "Vessels of less than 24 metres carrying 12 passengers or fewer",
    "short": "Passenger vessels",
    "year": 2020,
    "pdf": "pdf/2020-01-14-63.pdf",
    "publisher": "https://lovdata.no/static/lovtidend/ltavd1/2020/sf-20200114-0063.pdf",
    "sha256": "e3cd7a05db8e89da52a4811d1220324906c1ca44bc7b4df9df7472b463c72ae7",
    "pages": 6,
    "published": "2020-01-24",
    "tagEvidence": {"authority":"passengerIssuer", "published":"passengerPublished", "effective":"passengerEffective"},
    "effective": "2020-02-01"
  }
};

const sourcePassages = {
  "cargoIssuer": {"doc":"cargo","page":1,"citation":"Hjemmel","text":"Fastsatt av Sjøfartsdirektoratet 16. desember 2025","boxes":[[111.57,272.17,292.03,282.13]]},
  "cargoPublished": {"doc":"cargo","page":1,"citation":"Kunngjøring","text":"Kunngjort 18. desember 2025","boxes":[[70.85,204.75,214.15,218.03]]},
  "repairsIssuer": {"doc":"repairs","page":1,"citation":"Hjemmel","text":"Fastsatt av Sjøfartsdirektoratet 15. september 2021","boxes":[[111.62,306.26,294.53,314.36]]},
  "repairsPublished": {"doc":"repairs","page":1,"citation":"Kunngjøring","text":"Kunngjort 2. november 2021","boxes":[[70.82,207.22,210.13,218.02]]},
  "repairsEffective": {"doc":"repairs","page":254,"citation":"Del V","text":"Forskriften trer i kraft 19. september 2021.","boxes":[[79.82,158.92,268.02,168.86]]},
  "passengerIssuer": {"doc":"passenger","page":1,"citation":"Hjemmel","text":"Fastsatt av Sjøfartsdirektoratet 14. januar 2020","boxes":[[111.5,273.86,280.01,281.96]]},
  "passengerPublished": {"doc":"passenger","page":1,"citation":"Kunngjøring","text":"Kunngjort 24. januar 2020","boxes":[[70.82,206.98,198.11,217.78]]},
  "passengerEffective": {"doc":"passenger","page":6,"citation":"§ 19. Ikrafttredelse","text":"Forskriften trer i kraft 1. februar 2020.","boxes":[[79.82,91.96,249.17,101.9]]},
  "small": {
    "doc": "cargo",
    "page": 16,
    "citation": "§ 58(1)",
    "text": "(1) Lukket skip med største lengde under 15 meter skal ha minst to vanntette skott.",
    "boxes": [
      [
        69.85,
        550.34,
        436.3,
        564.54
      ]
    ]
  },
  "loaSmall": {
    "doc": "cargo",
    "page": 16,
    "citation": "§ 58(1)",
    "text": "største lengde under 15 meter",
    "boxes": [
      [
        162.11,
        550.34,
        294.24,
        564.54
      ]
    ]
  },
  "closed": {
    "doc": "cargo",
    "page": 16,
    "citation": "§ 58(1)",
    "text": "Lukket skip",
    "boxes": [
      [
        85.43,
        550.34,
        139.68,
        564.54
      ]
    ]
  },
  "two": {
    "doc": "cargo",
    "page": 16,
    "citation": "§ 58(1)",
    "text": "skal ha minst to vanntette skott",
    "boxes": [
      [
        294.99,
        550.34,
        433.55,
        564.54
      ]
    ]
  },
  "large": {
    "doc": "cargo",
    "page": 16,
    "citation": "§ 58(2)",
    "text": "(2) Lukket skip med største lengde 15 meter eller mer skal ha minst tre vanntette skott, der ett av skottene skal være et kollisjonsskott plassert minst 0,05 x L fra forre perpendikulær.",
    "boxes": [
      [
        69.85,
        568.99,
        536.78,
        583.19
      ],
      [
        69.85,
        581.64,
        402.71,
        595.84
      ]
    ]
  },
  "loaLarge": {
    "doc": "cargo",
    "page": 16,
    "citation": "§ 58(2)",
    "text": "største lengde 15 meter eller mer",
    "boxes": [
      [
        162.11,
        568.99,
        308.58,
        583.19
      ]
    ]
  },
  "closedLarge": {
    "doc": "cargo",
    "page": 16,
    "citation": "§ 58(2)",
    "text": "Lukket skip",
    "boxes": [
      [
        85.43,
        568.99,
        139.68,
        583.19
      ]
    ]
  },
  "three": {
    "doc": "cargo",
    "page": 16,
    "citation": "§ 58(2)",
    "text": "skal ha minst tre vanntette skott",
    "boxes": [
      [
        309.33,
        568.99,
        450.94,
        583.19
      ]
    ]
  },
  "collision": {
    "doc": "cargo",
    "page": 16,
    "citation": "§ 58(2)",
    "text": "skal være et kollisjonsskott plassert minst 0,05 x L fra forre perpendikulær.",
    "boxes": [
      [
        69.85,
        581.64,
        402.71,
        595.84
      ]
    ]
  },
  "scope": {
    "doc": "cargo",
    "page": 1,
    "citation": "§ 1(1)",
    "text": "(1) Forskriften gjelder for norske lasteskip med lengde (L) under 24 meter med bruttotonnasje under 500.",
    "boxes": [
      [
        69.85,
        416.19,
        535.55,
        430.39
      ]
    ]
  },
  "national": {
    "doc": "cargo",
    "page": 1,
    "citation": "§ 1(1)",
    "text": "norske lasteskip",
    "boxes": [
      [
        185.92,
        416.19,
        258.5,
        430.39
      ]
    ]
  },
  "regLength": {
    "doc": "cargo",
    "page": 1,
    "citation": "§ 1(1)",
    "text": "lengde (L) under 24 meter",
    "boxes": [
      [
        280.93,
        416.19,
        398.38,
        430.39
      ]
    ]
  },
  "tonnage": {
    "doc": "cargo",
    "page": 1,
    "citation": "§ 1(1)",
    "text": "bruttotonnasje under 500",
    "boxes": [
      [
        420.83,
        416.19,
        532.8,
        430.39
      ]
    ]
  },
  "passengerScope": {
    "doc": "passenger",
    "page": 1,
    "citation": "§ 1(1)",
    "text": "(1) Denne forskriften gjelder for norske og utenlandske fartøy med største lengde under 24 meter som fører 12 eller færre passasjerer i Norges territorialfarvann og på elver og innsjøer. Forskriften gjelder også i territorialfarvannet ved Svalbard.",
    "boxes": [
      [
        69.82,
        374.45,
        519.88,
        388.69
      ],
      [
        69.82,
        387.17,
        538.37,
        401.41
      ],
      [
        69.82,
        399.77,
        224,
        414.01
      ]
    ]
  },
  "flags": {
    "doc": "passenger",
    "page": 1,
    "citation": "§ 1(1)",
    "text": "norske og utenlandske fartøy",
    "boxes": [
      [
        69.82,
        374.45,
        519.88,
        388.69
      ]
    ]
  },
  "paxLoa": {
    "doc": "passenger",
    "page": 1,
    "citation": "§ 1(1)",
    "text": "største lengde under 24 meter",
    "boxes": [
      [
        69.82,
        374.45,
        519.88,
        388.69
      ]
    ]
  },
  "passengers": {
    "doc": "passenger",
    "page": 1,
    "citation": "§ 1(1)",
    "text": "fører 12 eller færre passasjerer",
    "boxes": [
      [
        69.82,
        387.17,
        206.24,
        401.41
      ]
    ]
  },
  "waters": {
    "doc": "passenger",
    "page": 1,
    "citation": "§ 1(1)",
    "text": "i Norges territorialfarvann og på elver og innsjøer. i territorialfarvannet ved Svalbard.",
    "boxes": [
      [
        206.87,
        387.17,
        430.6,
        401.41
      ],
      [
        69.82,
        399.77,
        224,
        414.01
      ]
    ]
  },
  "transition": {
    "doc": "cargo",
    "page": 3,
    "citation": "§ 9(1)",
    "text": "(1) For skip som har byggekontrakt inngått før 1. januar 2026 og som er levert før 1. januar 2027, gjelder bestemmelsene som gjaldt for norske skip da skipet ble bygget. I tillegg gjelder senere endringer med virkning for eksisterende skip, slik som bestemt i tidligere gjeldende forskrifter og i denne forskriftens kapittel 15. Skip uten byggekontrakt skal være kjølstrukket eller på et tilsvarende byggetrinn før 1. april 2026.",
    "boxes": [
      [
        69.85,
        302.5,
        534.34,
        316.7
      ],
      [
        69.85,
        315.15,
        518.44,
        329.35
      ],
      [
        69.85,
        327.8,
        522.43,
        342
      ],
      [
        69.85,
        340.45,
        529.15,
        354.65
      ],
      [
        69.85,
        353.1,
        96.6,
        367.3
      ]
    ]
  },
  "contract": {
    "doc": "cargo",
    "page": 3,
    "citation": "§ 9(1)",
    "text": "byggekontrakt inngått før 1. januar 2026",
    "boxes": [
      [
        162.43,
        302.5,
        342.82,
        316.7
      ]
    ]
  },
  "delivery": {
    "doc": "cargo",
    "page": 3,
    "citation": "§ 9(1)",
    "text": "levert før 1. januar 2027",
    "boxes": [
      [
        389.71,
        302.5,
        498.31,
        316.7
      ]
    ]
  },
  "keel": {
    "doc": "cargo",
    "page": 3,
    "citation": "§ 9(1)",
    "text": "kapittel 15. Skip uten byggekontrakt skal være kjølstrukket eller på et tilsvarende byggetrinn før 1. april 2026.",
    "boxes": [
      [
        69.85,
        340.45,
        529.15,
        354.65
      ],
      [
        69.85,
        353.1,
        96.6,
        367.3
      ]
    ]
  },
  "transfer": {
    "doc": "cargo",
    "page": 52,
    "citation": "§ 158(5)",
    "text": "c. fartøy hvor personer om bord skal overføres mellom fartøyet og anlegg eller installasjoner for fornybar energiproduksjon til sjøs. Med fornybar energiproduksjon menes produksjon av elektrisk energi ved utnytting av fornybare energiressurser, for eksempel vind, bølger og tidevann.",
    "boxes": [
      [
        74.22,
        175.46,
        543.14,
        189.66
      ],
      [
        87.85,
        188.11,
        530.37,
        202.31
      ],
      [
        87.85,
        200.76,
        433.19,
        214.96
      ]
    ]
  },
  "target": {
    "doc": "cargo",
    "page": 52,
    "citation": "§ 158(5)",
    "text": "I forskrift 14. januar 2020 nr. 63 om fartøy under 24 meter som fører 12 eller færre passasjerer gjøres Ny § 1 annet ledd bokstav c skal lyde:",
    "boxes": [
      [
        80.85,
        101.42,
        528.21,
        115.62
      ],
      [
        69.85,
        160.81,
        239.86,
        175.01
      ]
    ]
  },
  "excluding": {
    "doc": "passenger",
    "page": 1,
    "citation": "§ 1(2)",
    "text": "(2) Forskriften gjelder ikke for:",
    "boxes": [
      [
        69.82,
        418.51,
        209.84,
        432.75
      ]
    ]
  },
  "force": {
    "doc": "cargo",
    "page": 48,
    "citation": "§ 157",
    "text": "Forskriften trer i kraft 1. januar 2026.",
    "boxes": [
      [
        78.85,
        694.83,
        245.81,
        709.03
      ]
    ]
  },
  "repairScope": {"doc": "repairs", "page": 1, "citation": "I · § 1(1)", "text": "(1) Forskriften gjelder for norske passasjerskip med lengde 24 meter eller mer bygd i stål eller likeverdig materiale som skal gå i innenriksfart i havområdene A, B, C eller D innenfor EØS.", "boxes": [[70.82, 587.52, 532.6, 597.46], [70.82, 600.12, 434.4, 610.06]]},
  "repairExclusions": {"doc": "repairs", "page": 2, "citation": "I · § 1(4)", "text": "(4) Forskriften gjelder ikke for a. hurtiggående passasjerfartøy, jf. § 2 første ledd bokstav j b. skip som omfattes av forskrift 17. juni 2014 nr. 768 om særlige regler for skip som er vernet eller fredet c. seilskip d. skip som ikke har mekaniske framdriftsmidler e. treskip som følger forskrift 23. januar 2020 nr. 69 om åpne treskip som fører flere enn 12 passasjerer f. skip som er sertifisert for fartsområde 2 og mindre g. tenderfartøy h. skip som brukes til transport eller innkvartering av industrielt personell.", "boxes": [[70.82, 73.46, 205.81, 83.4], [77.18, 86.2, 338.62, 96.14], [76.58, 102.28, 545.39, 112.22], [77.18, 118.36, 122.52, 128.3], [76.58, 134.44, 291.96, 144.38], [77.18, 150.52, 531.85, 160.46], [78.5, 166.72, 310.55, 176.66], [76.58, 182.8, 142.68, 192.74], [76.58, 198.88, 404.84, 208.82]]},
  "repairs": {"doc": "repairs", "page": 1, "citation": "I · § 1(3)", "text": "(3) Større reparasjoner, endringer, ombygginger og utrustning i forbindelse med dette skal oppfylle kravene til nytt skip fastsatt i § 8 andre ledd bokstav a. Dette omfatter enhver endring som vesentlig endrer et skips dimensjoner eller passasjerkapasitet eller vesentlig øker et skips levetid, og enhver ombygging av skip til passasjerskip. Endringer som utelukkende er ment å bedre evnen til å holde skipet flytende, skal ikke anses som større endringer.", "boxes": [[70.82, 650.16, 506.86, 660.1], [70.82, 662.76, 541.11, 672.7], [70.82, 675.36, 535.83, 685.3], [70.82, 688.08, 526.48, 698.01], [70.82, 700.68, 213.01, 710.61]]},
  "workTypes": {"doc": "repairs", "page": 1, "citation": "I · § 1(3)", "text": "Større reparasjoner, endringer, ombygginger og utrustning i forbindelse med dette", "boxes": [[86.52, 650.16, 447.02, 660.1]]},
  "newShip": {"doc": "repairs", "page": 1, "citation": "I · § 1(3)", "text": "skal oppfylle kravene til nytt skip", "boxes": [[449.78, 650.16, 506.86, 660.1], [70.82, 662.76, 158.61, 672.7]]},
  "newShipRef": {"doc": "repairs", "page": 1, "citation": "I · § 1(3)", "text": "§ 8 andre ledd bokstav a", "boxes": [[200.94, 662.76, 310.97, 672.7]]},
  "includedChanges": {"doc": "repairs", "page": 1, "citation": "I · § 1(3)", "text": "Dette omfatter enhver endring som vesentlig endrer et skips dimensjoner eller passasjerkapasitet eller vesentlig øker et skips levetid, og enhver ombygging av skip til passasjerskip.", "boxes": [[313.6, 662.76, 541.11, 672.7], [70.82, 675.36, 535.83, 685.3], [70.82, 688.08, 164.74, 698.01]]},
  "buoyancy": {"doc": "repairs", "page": 1, "citation": "I · § 1(3)", "text": "Endringer som utelukkende er ment å bedre evnen til å holde skipet flytende, skal ikke anses som større endringer.", "boxes": [[167.5, 688.08, 526.48, 698.01], [70.82, 700.68, 213.01, 710.61]]}
};
