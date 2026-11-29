from collections import deque

from .identity import SourceIndex
from .jobs import discover


def find_new_sources(editions, topic, host, count, model, jurisdiction=None):
    index = SourceIndex(editions)
    accepted = []
    recent = deque(maxlen=8)
    empty_passes = 0
    for _ in range((count + 11) // 12 + 2):
        needed = count - len(accepted)
        if needed == 0 or empty_passes == 2:
            break
        size = min(12, max(2, needed * 2))
        candidates = discover(topic, host, size, model, jurisdiction, recent)
        found = 0
        for doc in candidates:
            recent.append(doc["id"])
            if index.duplicate(doc):
                continue
            index.add(doc)
            accepted.append(doc)
            found += 1
            if len(accepted) == count:
                break
        empty_passes = 0 if found else empty_passes + 1
    return accepted
