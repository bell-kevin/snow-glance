import json, datetime as dt, csv, io, re
from pictures import get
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
snow = re.compile("(?i)ice|snow|frost"); wet = re.compile("(?i)wet|moist|slush")
