A="snow-glance-test/0.1"
g(){ curl -sS -L --max-time 40 -A "$A" "$@"; }
t(){ sed 's/<style>.*//' | sed 's/<[^>]*>//g' | grep -v '^\s*$' | sed -n '/^.docutils pre/,$p' | head -$1; }
echo "== webcams help"; g "https://mesonet.agron.iastate.edu/json/webcams.py?help" | t 120
echo "== rwis help"; g "https://mesonet.agron.iastate.edu/cgi-bin/request/rwis.py?help" | t 170
echo "== rwis cams json"; g "https://mesonet.agron.iastate.edu/json/webcams.py?network=IDOT&ts=202601151800" | head -c 900
echo; echo "== one dir"; g "https://mesonet.agron.iastate.edu/archive/data/2026/01/15/camera/IDOT-010-00/" | grep -o 'href="[^"]*"' | head -5
g "https://mesonet.agron.iastate.edu/archive/data/2026/01/15/camera/IDOT-010-00/" | grep -c jpg
echo "== rwis sample"; g "https://mesonet.agron.iastate.edu/cgi-bin/request/rwis.py?stations=_ALL&vars=tmpf,tfs0,tfs0_text,tfs1,tfs1_text&sts=2026-01-15T18:00Z&ets=2026-01-15T18:20Z&what=txt&tz=UTC&delim=comma&gis=yes" | head -60
echo "== zenodo"; g "https://zenodo.org/api/records/8370665" | python3 -c "
import json,sys
d=json.load(sys.stdin); print(d['metadata'].get('license'), d['metadata']['title']); [print(f['key'],f['size']) for f in d['files'][:20]]; print(d['metadata']['description'][:1500])"
