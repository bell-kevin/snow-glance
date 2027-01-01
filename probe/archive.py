"""Pictures from the Iowa Environmental Mesonet's archive: many winters, day and night, snow and no snow."""
import json, random, sys, time, datetime as dt, csv, io, math, re
from common import *
from pictures import get, decode
random.seed(7); part = int(sys.argv[1]); parts = int(sys.argv[2]); eyes = Eyes(); keep = Keep("out")
B = "https://mesonet.agron.iastate.edu"
def rwis(t):
    a, b = t - dt.timedelta(minutes=25), t + dt.timedelta(minutes=5)
    u = f"{B}/cgi-bin/request/rwis.py?network=IA_RWIS&stations=_ALL&src=atmos&vars=tmpf,tfs0,tfs0_text,tfs1,tfs1_text,tfs2_text,tfs3_text&sts={a:%Y-%m-%dT%H:%MZ}&ets={b:%Y-%m-%dT%H:%MZ}&what=txt&tz=UTC&delim=comma&gis=yes"
    rows = {}
    for r in csv.DictReader(io.StringIO(get(u, timeout=60)[0].decode())): rows[r["station"]] = r
    return rows
def cams(t):
    d = json.loads(get(f"{B}/geojson/webcam.py?network=IDOT&ts={t:%Y-%m-%dT%H:%M:00Z}", timeout=60)[0])
    return d["features"]
times = []
for _ in range(260):
    y = random.choice(range(2019, 2027)); m = random.choice([(y, 1), (y, 2), (y, 3), (y - 1, 12), (y - 1, 11)])
    times.append(dt.datetime(*m, random.randint(1, 28), random.randint(0, 23), random.choice([0, 20, 40])))
times = times[part - 1::parts]
snow = re.compile("(?i)ice|snow|frost"); wet = re.compile("(?i)wet|moist|slush")
got = []
for t in times:
    try: r = rwis(t)
    except Exception as e: print("rwis", t, e); continue
    txt = [" ".join(str(v) for k, v in x.items() if k.endswith("_text")) for x in r.values()]
    got.append((sum(bool(snow.search(s)) for s in txt) / max(1, len(txt)), sum(bool(wet.search(s)) for s in txt) / max(1, len(txt)), t, r))
    time.sleep(.3)
got.sort(key=lambda g: -g[0]); print([(round(a, 2), round(b, 2), str(t)) for a, b, t, _ in got[:12]], len(got))
n = int(sys.argv[3])
pick = got[:n // 2] + sorted(got[n // 2:], key=lambda g: -g[1])[:n // 4] + random.sample(got[n // 2 + n // 4:], min(n // 4, len(got) - n // 2 - n // 4))
first = True
for a, b, t, r in pick:
    try: fs = cams(t)
    except Exception as e: print("cams", t, e); continue
    if first: print(len(fs), json.dumps(fs[:2])[:900]); first = False
    fs = [f for f in fs if f["properties"].get("url", "").endswith(".jpg")]
    for f in random.sample(fs, min(12, len(fs))):
        q = f["properties"]; lng, lat = f["geometry"]["coordinates"][:2]
        near = min(r.values(), key=lambda x: math.hypot(float(x["latitude"]) - lat, (float(x["longitude"]) - lng) * .74)) if r else None
        try:
            im = decode(get(q["url"])[0])
            if im is None: continue
            keep.add(q["url"].split("/")[-1][:-4], im, eyes(im), set="iowa", lat=lat, lng=lng, place=q.get("name"), at=str(t), rwis={k: near[k] for k in near if k.startswith("t") or k == "obtime"} if near else None,
                     km=111 * math.hypot(float(near["latitude"]) - lat, (float(near["longitude"]) - lng) * .74) if near else None)
        except Exception as e: print(q["url"], e)
        time.sleep(.25)
keep.save(); print(len(keep.meta), {k: round(v / max(1, len(keep.meta)) / 3 * 1000, 1) for k, v in eyes.t.items()}, "ms per view")
