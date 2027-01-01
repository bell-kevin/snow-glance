"""How old each owner says its pictures are, and whether the picture's own words agree."""
import json, sys, time, random, collections, concurrent.futures as cf
sys.path.insert(0, "cameras")
import catalog
from pictures import newest
random.seed(3)
def one(o):
    try: rows = catalog.ask_owner(o)
    except Exception as e: return o, repr(e)[:80]
    out, bad = [], collections.Counter()
    for k in random.sample(list(rows), min(12, len(rows))):
        try: im, mark, taken = newest(rows[k]); out.append(None if taken is None else round((time.time() - taken) / 60)); bad[(mark or "-")[:1]] += 1
        except Exception as e: bad[type(e).__name__ + str(e)[:40]] += 1
        time.sleep(1)
    return o, out, dict(bad), rows[k].get("still")
with cf.ThreadPoolExecutor(14) as p:
    for r in p.map(one, catalog.OWNERS): print(*r)
