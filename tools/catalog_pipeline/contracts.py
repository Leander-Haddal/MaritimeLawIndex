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
                         "country", "libraryRegion", "category", "language")
}, publisher={**TEXT, "description": "Direct official HTTPS URL to the downloadable PDF."},
   landing={**TEXT, "description": "Official HTTPS web page publishing the document."}, year=INTEGER)
FINDER_SCHEMA = fields(sources=array(SOURCE))
