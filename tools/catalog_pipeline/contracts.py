def fields(**properties):
    return {
        "type": "object", "properties": properties, "required": list(properties),
        "additionalProperties": False,
    }


def array(items):
    return {"type": "array", "items": items}


TEXT = {"type": "string"}
INTEGER = {"type": "integer"}
SOURCE = fields(**{
    key: TEXT for key in ("id", "title", "officialTitle", "authority", "jurisdiction",
                         "country", "libraryRegion", "category", "language", "publisher", "landing")
}, year=INTEGER)
FINDER_SCHEMA = fields(sources=array(SOURCE))

FACT = fields(concept=TEXT, label=TEXT, op=TEXT, value={"anyOf": [TEXT, {"type": "number"}, {"type": "null"}]}, kind=TEXT)
TERM = fields(phrase=TEXT, facts=array(FACT))
GROUP = fields(alternatives=array(TERM))
RULE = fields(when=array(GROUP), unless=array(GROUP), outcomes=array(TERM),
              negative={"type": "boolean"}, references=array(TERM))
MAPPER_SCHEMA = fields(
    concepts=array(fields(id=TEXT, name=TEXT, aliases=TEXT,
                         type={"type": "string", "enum": ["", "number", "date", "choice", "flag", "length", "year"]},
                         unit=TEXT)),
    provisions=array(fields(citation=TEXT, title=TEXT, topic=TEXT, page=INTEGER,
                             firstLine=INTEGER, lastLine=INTEGER, quote=TEXT, rules=array(RULE),
                             semantic=array(fields(role={"type": "string", "enum": [
                                 "subject", "criterion", "obligation", "reference", "scope", "definition", "connector"
                             ]}, phrase=TEXT)))),
    coverage=TEXT,
)
