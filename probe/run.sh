A="snow-glance-test/0.1"
g(){ curl -sS -L --max-time 40 -A "$A" "$@"; }
echo "== webcams help"; g "https://mesonet.agron.iastate.edu/json/webcams.py?help" | sed 's/<[^>]*>//g' | grep -v '^\s*$' | head -120
echo "== rwis help"; g "https://mesonet.agron.iastate.edu/cgi-bin/request/rwis.py?help" | sed 's/<[^>]*>//g' | grep -v '^\s*$' | head -150
echo "== archive camera folder"; g "https://mesonet.agron.iastate.edu/archive/data/2026/01/15/camera/" | grep -o 'href="[^"]*"' | head -60
g "https://mesonet.agron.iastate.edu/archive/data/2026/01/15/camera/" | grep -c IDOT
echo "== robots"; g https://mesonet.agron.iastate.edu/robots.txt
echo "== webcams json"; g "https://mesonet.agron.iastate.edu/json/webcams.py?network=IDOT&ts=202601151800" | head -c 1500
echo; echo "== metar"; g -o m.gz https://aviationweather.gov/data/cache/metars.cache.csv.gz; ls -l m.gz; gzip -dc m.gz | head -9 | cut -c1-900
echo "== currents"; g "https://mesonet.agron.iastate.edu/api/1/currents.json?networkclass=ASOS&minutes=90" | head -c 1500
echo "== hf"; curl -sSIL --max-time 20 https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/main/onnx/vision_model_quantized.onnx | grep -i "^HTTP\|length"
echo "== nohrsc"; g "https://mapservices.weather.noaa.gov/raster/rest/services/snow/NOHRSC_Snow_Analysis/MapServer?f=json" | head -c 1500
