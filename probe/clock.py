"""Is the time we give a picture the one that's printed on it? Nine cameras of every owner, with the headers they send, at full size."""
import sys, json, random, time, threading, collections, pathlib, email.utils
sys.path.insert(0, "cameras")
import cv2
from pictures import get, decode, picture
random.seed(5); L, N, C = (json.load(open(f"data/{f}.json")) for f in ("list", "now", "cameras")); cams = L["cameras"]
live = [r[0] for r, l in zip(C["cameras"], N["look"]) if l != "-"]; own = collections.defaultdict(list)
for n in live: own[cams[n]["owner"]].append(n)
out = pathlib.Path("out"); (out / "pic").mkdir(parents=True); meta = []
def go(o, names):
    for n in random.sample(names, min(9, len(names))):
        t = time.time(); c = cams[n]; h = {}
        try:
            if "still" in c: data, h = get(c["still"]); im = decode(data)
            else: im = picture(c)
            if im is None: raise ValueError("none")
            lm = h.get("Last-Modified"); cv2.imwrite(str(out / "pic" / f"{n}.jpg"), im, [cv2.IMWRITE_JPEG_QUALITY, 90])
            meta.append({"name": n, "owner": o, "place": c["place"], "lat": c["lat"], "lng": c["lng"], "got": t, "lm": email.utils.parsedate_to_datetime(lm).timestamp() if lm else None, "headers": {k: h.get(k) for k in ("Last-Modified", "Date", "Age", "Cache-Control", "ETag", "Access-Control-Allow-Origin", "Server", "Content-Type")}, "still": "still" in c, "size": im.shape[:2]})
        except Exception as e: print(n, type(e).__name__, str(e)[:60])
        time.sleep(1)
T = [threading.Thread(target=go, args=x) for x in own.items()]; [t.start() for t in T]; [t.join() for t in T]
json.dump(meta, open(out / "meta.json", "w"))
for o in sorted(own):
    m = [x for x in meta if x["owner"] == o]
    if m: print("CLOCK", o, len(m), "still" if m[0]["still"] else "video", "last-modified", [round((x["got"] - x["lm"]) / 60, 1) if x["lm"] else None for x in m], "age", {x["headers"]["Age"] for x in m} , "cors", {x["headers"]["Access-Control-Allow-Origin"] for x in m}, "cc", {x["headers"]["Cache-Control"] for x in m})
