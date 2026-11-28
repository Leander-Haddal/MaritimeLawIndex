libraryRules["sjokart"] = {
  "sjokart-1": {
    "rules": [
      {
        "when": [
          {
            "text": "for norske fiske- og fangstfartøy",
            "proof": "sjokart-1"
          }
        ],
        "then": [
          {
            "text": "navigatøren skal ha tilgang til nødvendige ajourførte/oppdaterte kart for den planlagte reisen.",
            "proof": "sjokart-1"
          }
        ]
      }
    ],
    "classifications": [
      {
        "when": [],
        "then": [
          {
            "text": "Med ajourførte kart menes kart som er produsert/distribuert av offisiell sjøkartmyndighet og som er oppdatert på bakgrunn av seneste data fra ansvarlig sjøkartmyndighet.",
            "proof": "sjokart-1"
          }
        ]
      }
    ]
  },
  "sjokart-2": {
    "rules": [
      {
        "when": [
          {
            "options": [
              {
                "text": "1. Fartøyet har oppdaterte papirkart som dekker området for den planlagte reisen",
                "proof": "sjokart-2"
              },
              {
                "text": "2. Fartøyet er utstyrt med typegodkjent ECDIS (Electronic Chart Display and Information System) med tilhørende ENC-er for farvannet som fartøyet seiler i, og a. Fartøyet er utstyret med en reserveløsning, som kan være: i. én ekstra ECDIS reserveløsning, inklusive ENC-er, eller ii. oppdaterte papirkart",
                "proof": "sjokart-2"
              }
            ]
          }
        ],
        "then": [
          {
            "text": "Kravet om tilgjengelige kart om bord i norske fiske- og fangstfartøy anses oppfylt",
            "proof": "sjokart-2"
          }
        ]
      }
    ]
  },
  "sjokart-3": {
    "rules": [
      {
        "when": [
          {
            "text": "Fartøy som seiler i områder som ikke er dekket av ENC",
            "proof": "sjokart-3"
          }
        ],
        "then": [
          {
            "text": "skal være utrustet med oppdaterte papirkart.",
            "proof": "sjokart-3"
          }
        ]
      }
    ]
  }
};
