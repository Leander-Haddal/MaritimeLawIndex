import re
from datetime import date

ROLE_CONCEPTS = {
    "Condition": "ruleCondition", "Requirement": "ruleOutcome", "Exclusion": "ruleExclusion",
    "Exception": "ruleException", "Reference": "ruleReference", "Scope": "ruleScope",
    "Definition": "ruleDefinition",
}

VOCABULARY = {
    key: {"name": name, "aliases": aliases, "type": "choice"}
    for key, name, aliases in (
        ("ruleCondition", "Rule condition", "if condition vilkår dersom"),
        ("ruleOutcome", "Rule outcome", "then requirement duty plikt krav"),
        ("ruleExclusion", "Rule exclusion", "then not prohibition forbud"),
        ("ruleException", "Rule exception", "unless exemption unntak fritak"),
        ("ruleReference", "Rule reference", "reference citation hjemmel"),
        ("ruleScope", "Rule scope", "application scope virkeområde"),
        ("ruleDefinition", "Rule definition", "definition meaning definisjon"),
    )
}

KEYWORDS = {
    "paperCharts": ("Paper charts", r"papirkart"),
    "electronicCharts": ("Electronic charts (ENC)", r"\benc(?:-er)?\b"),
    "ecdis": ("ECDIS", r"\becdis\b"),
    "chartBackup": ("Chart backup", r"reserveløsning|reservearrangement"),
    "recreationalVessel": ("Recreational vessel", r"fritidsfartøy|fritidsbåt|fritidsformål"),
    "oilPollution": ("Oil release", r"oljeutslipp"),
    "verbalNotice": ("Verbal notice", r"muntlig melding"),
    "writtenReport": ("Written report", r"skriftlig rapport|rapportere.{0,90}skriftlig"),
    "promptNotice": ("Notice without undue delay", r"uten ugrunnet opphold"),
    "policeNotice": ("Police notice", r"\bpolitiet\b"),
    "fishingVessel": ("Fishing vessel", r"fiske- og fangstfartøy|fiskefartøy"),
    "recognizedOrganization": ("Recognized organization", r"anerkjente klasseselskap"),
    "flagAdministration": ("Flag administration", r"flaggstat|sjøfartsadministrasjon"),
    "manufacturer": ("Manufacturer", r"produsent|har produsert"),
    "notifiedBody": ("Notified body", r"teknisk(?:e)? kontrollorgan"),
    "onboardRetention": ("Retention on board", r"oppbevar\w*.{0,35}om bord|oppbevares om bord"),
    "englishDocumentation": ("English documentation", r"skal være på engelsk"),
    "safetyManning": ("Safety manning", r"sikkerhetsbemanning"),
    "workSchedule": ("Work schedule", r"vaktstart|vaktplan|arbeidstid"),
    "radioContact": ("Coastal radio", r"kystradiostasjon"),
    "rescueCoordination": ("Rescue coordination", r"hovedredningssentral"),
    "vesselStability": ("Vessel stability", r"stabilitet|lastekondisjoner"),
    "regularRoute": ("Regular route", r"rutegående|inn i rute|oppstart i ruten"),
    "annualInspection": ("Annual inspection", r"årlig kontroll|årlige kontrollen|årlige.*undersøkelse"),
    "underwayInspection": ("Underway inspection", r"kontroll mens skipet er underveis"),
    "certification": ("Certification", r"sertifi(?:kat|sert|sering)|påtegning"),
    "newConstruction": ("New construction", r"nytt skip|skip som er bygget fra"),
    "conversion": ("Major conversion", r"større ombyg(?:g)?ning|større endringer"),
    "noCommercialEngine": ("Engine commercially unavailable", r"ikke er kommersielt tilgjengelig"),
    "emissionControlArea": ("Emission control area", r"lavutslippsområde"),
    "ministerialExemption": ("Authority exemption", r"søke.{0,55}unntak|gjøre unntak|akseptere.{0,10}utsettelse"),
    "genderNeutralTitles": ("Gender-neutral terminology", r"kjønnsnøytral\w*|\bpronomen\b"),
    "chiefDeckOfficer": ("Chief deck officer", r"overstyrmann|dekkssjef"),
    "marineEngineMechanic": ("Marine engine mechanic", r"motormann|skipsmotormekaniker"),
    "inspectorTitle": ("Inspector title", r"besiktelsesmann|inspektør"),
    "emergencyStop": ("Emergency stop mechanism", r"dødmannsknapp|nødstoppmekanisme"),
}

MEASURES = (
    ("ratedPower", "Rated engine power", "kW", r"ytelse\s+(over|under|minst|høyst)\s+(\d+(?:[,.]\d+)?)\s*kW"),
    ("totalPower", "Total engine power", "kW", r"samlet motoreffekt\s+(over|under|minst|høyst)\s+(\d+(?:[,.]\d+)?)\s*kW"),
    ("reportDeadline", "Reporting deadline", "h", r"(innen)\s+(\d+(?:[,.]\d+)?)\s*timer"),
    ("towingDuration", "Towing measurement duration", "min", r"(gjennom)\s+(\d+(?:[,.]\d+)?)\s*minutter"),
    ("towingInterval", "Towing reading interval", "s", r"(hvert)\s+(\d+(?:[,.]\d+)?)\s*sekund"),
)
OPERATORS = {"over": ">", "under": "<", "minst": "≥", "høyst": "≤", "innen": "≤", "gjennom": "=", "hvert": "="}
MONTHS = {month: number for number, month in enumerate(
    "januar februar mars april mai juni juli august september oktober november desember".split(), 1)}

for concept, (name, pattern) in KEYWORDS.items():
    VOCABULARY[concept] = {"name": name, "aliases": ""}
for concept, name, unit, pattern in MEASURES:
    VOCABULARY[concept] = {"name": name, "aliases": "", "type": "number", "unit": unit}
for window in (24, 168):
    VOCABULARY[f"restHours{window}"] = {"name": f"Rest in {window} hours", "aliases": "hviletid rest", "type": "number", "unit": "h"}


def fact(concept, label, criterion=None):
    result = {"concept": concept, "label": label}
    if criterion is not None:
        result["criterion"] = criterion
    return result


def number_value(value):
    number = float(value.replace(",", "."))
    return int(number) if number.is_integer() else number


def derived_facts(text, role):
    label = text if len(text) <= 88 else text[:87].rsplit(" ", 1)[0] + "…"
    yield fact(ROLE_CONCEPTS[role], label, {"op": "=", "value": text})
    for concept, (name, pattern) in KEYWORDS.items():
        if re.search(pattern, text, re.I):
            yield fact(concept, name)
    for concept, name, unit, pattern in MEASURES:
        for match in re.finditer(pattern, text, re.I):
            operator = OPERATORS[match[1].lower()]
            value = number_value(match[2])
            yield fact(concept, f"{name} {operator} {value} {unit}", {"op": operator, "value": value})
    for match in re.finditer(r"(?:\b(største lengde|lengde\s*\(L\)|lengde|skip)\s+)(over|under|minst|høyst)\s+(\d+(?:[,.]\d+)?)\s*(?:meter|m)\b", text, re.I):
        label, comparator, value = match.groups()
        operator = OPERATORS[comparator.lower()]
        criterion = {"op": operator, "value": number_value(value)}
        if label.lower() == "største lengde":
            criterion["kind"] = "LOA"
        elif "(" in label:
            criterion["kind"] = "L"
        yield fact("length", f"{criterion.get('kind', 'Length')} {operator} {criterion['value']} m", criterion)
    for match in re.finditer(r"(\d+)\s+timer.{0,60}?periode på\s+(24|168)\s+timer", text, re.I):
        value, window = map(int, match.groups())
        yield fact(f"restHours{window}", f"{value} hours in {window} hours", {"op": "=", "value": value})
    for term, concept in (("byggekontrakt", "contract"), ("kjølstrekkingsdato", "keel"), ("leveringsdato", "delivery")):
        pattern = rf"{term}\w*.{{0,45}}?(\d{{1,2}})\.\s+({'|'.join(MONTHS)})\s+(\d{{4}})\s+eller senere"
        for match in re.finditer(pattern, text, re.I):
            value = date(int(match[3]), MONTHS[match[2].lower()], int(match[1])).isoformat()
            yield fact(concept, f"{term} ≥ {value}", {"op": "≥", "value": value})
