"""Makes one list of every public road camera that this project may look at.

owners.json names each owner and the page with its rules. No list here needs a key,
an account or a sign-in, and a host whose robots.txt says no is left out. Each camera
becomes, under a name of its own,

  {"owner", "place", "lat", "lng", and a "still", a "video" or a "packed" address}

Where an owner has both, the still is used, because a video is more work for the owner.
The lists were first put together for Nine Tenths (https://github.com/bell-kevin/nine-tenths),
which looks for gas prices on the same cameras.

  python cameras/catalog.py <file to write>
"""
import concurrent.futures
import json
import pathlib
import re
import sys
import urllib.parse
import urllib.robotparser

from pictures import AGENT, get

HERE = pathlib.Path(__file__).parent


def ask(url):
    return json.loads(get(url, timeout=60, most=60_000_000)[0].decode("utf-8-sig"))


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", str(text).lower()).strip("-")


def layer(url, where="1=1"):
    """Every row of an open ArcGIS layer: (its fields, lat, lng)."""
    start = 0
    while True:
        query = urllib.parse.urlencode({"where": where, "outFields": "*", "outSR": 4326, "f": "json", "resultOffset": start, "resultRecordCount": 1000})
        answer = ask(f"{url}/query?{query}")
        rows = answer.get("features", [])
        for row in rows:
            spot = row.get("geometry") or {}
            if isinstance(spot.get("y"), (int, float)):
                yield row["attributes"], spot["y"], spot["x"]
        start += len(rows)
        if not rows or not answer.get("exceededTransferLimit"):
            return


def named(picture):
    """The name of a camera in its picture's address. The numbers in the list itself change every few hours."""
    name = (picture or "").split("/")[-1].split(".")[0]
    return re.sub(r"^(INDOT_\d+)_.*", r"\1", name)


def cars(url, video):
    """The list behind several states' 511 maps, all made by the same company."""
    for row in ask(url):
        if not row.get("public", True) or row.get("active") is False:
            continue
        for i, view in enumerate(row.get("views", [])):
            still = view.get("videoPreviewUrl") or (view["url"] if view.get("type") == "STILL_IMAGE" else None)
            link = {"still": still} if still else {}
            if video and ".m3u8" in view.get("url", ""):
                link["video"] = view["url"]
            if link:
                yield named(still) or f"{row['id']}-{i}", row["location"]["latitude"], row["location"]["longitude"], row["name"], link


def caltrans(owner):
    for d in range(1, 13):
        for row in ask(f"https://cwwp2.dot.ca.gov/data/d{d}/cctv/cctvStatusD{d:02}.json")["data"]:
            c = row["cctv"]
            if c["inService"] != "true":
                continue
            spot, film = c["location"], c["imageData"].get("streamingVideoURL", "")
            still = c["imageData"]["static"]["currentImageURL"]
            link = {"still": still, **({"video": film} if ".m3u8" in film else {})}
            yield f"d{d}-{slug(still.split('/')[-1][:-4])}", spot["latitude"], spot["longitude"], f"{spot['locationName']}, {spot['nearbyPlace']}", link


def wsdot(owner):
    for row, lat, lng in layer("https://data.wsdot.wa.gov/arcgis/rest/services/TravelInformation/TravelInfoCamerasWeather/FeatureServer/0"):
        if "images.wsdot.wa.gov" in row["ImageURL"]:
            yield slug(row["ImageURL"].split(".gov/")[1]), lat, lng, row["CameraTitle"], {"still": row["ImageURL"]}


def oregon(owner):
    text = get("https://tripcheck.com/Scripts/map/data/cctvinventory.js", most=20_000_000)[0].decode("utf-8-sig")
    for row in json.loads(text[text.index("{"):text.rindex("}") + 1])["features"]:
        a = row["attributes"]
        yield a["cameraId"], a["latitude"], a["longitude"], a["title"], {"still": "https://tripcheck.com/RoadCams/cams/" + a["filename"]}


def seattle(owner):
    for spot in ask("https://web.seattle.gov/Travelers/api/Map/Data?zoomId=13&type=2")["Features"]:
        for c in spot["Cameras"]:
            if c["Type"] == "sdot":
                yield c["Id"], *spot["PointCoordinate"], c["Description"], {"still": "https://www.seattle.gov/trafficcams/images/" + c["ImageUrl"]}


def redmond(owner):
    for row, lat, lng in layer("https://gis.redmond.gov/arcgis/rest/services/Traffic/Cameras/MapServer/0"):
        if row["d_Published"] == "Yes" and row["d_CameraStatus"] == "Enabled":
            yield row["TCID"], lat, lng, row["Description"], {"still": row["ImagePath"]}


def issaquah(owner):
    for row, lat, lng in layer("https://apps.issaquahwa.gov/server/rest/services/General_Mapservices/traffic_cameras/MapServer/0"):
        if "issaquahwa.gov" in (row["CamURL"] or ""):
            yield slug(row["CamURL"].split("/")[-1][:-4]), lat, lng, row["Description"], {"still": row["CamURL"]}


def sammamish(owner):
    for row, lat, lng in layer("https://maps.sammamishwa.gov/arcgis/rest/services/Transportation/TrafficCams/MapServer/0"):
        yield f"{row['ID']}-{row['OBJECTID']}", lat, lng, f"{row['Street_1']} at {row['Street_2']}", {"still": row["URL"]}


def kirkland(owner):
    for row, lat, lng in layer("https://services2.arcgis.com/loGMwowmR0OPlOQb/arcgis/rest/services/TRN_TrafficCams_10032022/FeatureServer/0"):
        if row["OWNER"] == "CoK":
            yield row["TRAFCAM_ID"], lat, lng, row["LOCATION"], {"still": row["IMAGE_"]}


def colorado(owner):
    yield from cars("https://cotg.carsprogram.org/cameras_v1/api/cameras", video=True)


def minnesota(owner):
    yield from cars("https://mntg.carsprogram.org/cameras_v1/api/cameras", video=False)


def indiana(owner):
    yield from cars("https://intg.carsprogram.org/cameras_v1/api/cameras", video=True)


def colorado_springs(owner):
    for row, lat, lng in layer("https://gis.coloradosprings.gov/arcgis/rest/services/TrafficCameras/TrafficCameras_PRO/MapServer/0"):
        if row["PublicFlag"] and not row["InactiveFl"]:
            yield row["ReferenceN"], lat, lng, row["CAMERA_LOC"], {"still": row["IMAGE_URL"]}


def loveland(owner):
    for row, lat, lng in layer("https://services1.arcgis.com/d4MV7N9xmuHYbLrF/arcgis/rest/services/Traffic_Cameras_view/FeatureServer/0"):
        for way in ("North", "South", "East", "West", "Multi"):
            if row.get(way):
                yield f"{row['OBJECTID']}-{way}", lat, lng, row["Name"], {"still": row[way]}


def utah(owner):
    for row, lat, lng in layer("https://services.arcgis.com/pA2nEVnB6tquxgOW/arcgis/rest/services/CCTV/FeatureServer/0"):
        link = (row["ImageUrl"] or "").replace("http://", "https://")
        if row["IsOnline"] == "True" and link.endswith((".jpeg", ".jpg")):
            yield link.split("aux")[-1].split(".")[0], lat, lng, row["DisplayName"], {"still": link}


def new_mexico(owner):
    for c in ask("https://servicev4.nmroads.com/RealMapWAR/GetCameraInfo")["cameraInfo"]:
        if c["enabled"] and c.get("snapshotFile"):
            yield c["name"], c["lat"], c["lon"], c["title"], {"still": c["snapshotFile"]}


def austin(owner):
    for row, lat, lng in layer("https://services.arcgis.com/0L95CJ0VTaxqcmED/ArcGIS/rest/services/TRANSPORTATION_traffic_cameras/FeatureServer/0", "CAMERA_STATUS='TURNED_ON'"):
        if row["SCREENSHOT_ADDRESS"]:
            yield row["CAMERA_ID"], lat, lng, " ".join(row["LOCATION_NAME"].split()), {"still": row["SCREENSHOT_ADDRESS"]}


def texas(owner):
    for d in "ABL AMA ATL AUS BMT BRY BWD CHS CRP DAL ELP FTW HOU LBB LFK LRD ODA PAR PHR SAT SJT TYL WAC WFS YKM".split():
        ways = ask(f"https://its.txdot.gov/its/DistrictIts/GetCctvStatusListByDistrict?districtCode={d}")["roadwayCctvStatuses"]
        for way in ways.values():
            for c in way:
                code = c.get("icd_Id") or c.get("icdId") or c.get("name")
                yield f"{d}-{code}", c["latitude"], c["longitude"], c.get("name", code), {
                    "packed": f"https://its.txdot.gov/its/DistrictIts/GetCctvSnapshotByIcdId?icdId={urllib.parse.quote(str(code))}&districtCode={d}"}


def north_dakota(owner):
    for row in ask("https://travelfiles.dot.nd.gov/geojson_nc/cameras.json")["features"]:
        lng, lat = row["geometry"]["coordinates"][:2]
        for c in row["properties"]["Cameras"]:
            if c["FullPath"].startswith("https://www.dot.nd.gov/"):
                yield c["FullPath"].split("/")[-1].rsplit(".", 1)[0], lat, lng, c["Description"], {"still": c["FullPath"]}


def south_dakota(owner):
    for row in ask("https://sd.cdn.iteris-atis.com/geojson/icons/metadata/icons.cameras.geojson")["features"]:
        lng, lat = row["geometry"]["coordinates"][:2]
        for c in row["properties"]["cameras"]:
            yield f"{row['id']}-{c['id']}", lat, lng, c["description"], {"still": c["image"]}


def alabama(owner):
    for c in ask("https://api.algotraffic.com/v4/Cameras"):
        if c["accessLevel"] == "Public":
            spot = c["location"]
            yield c["id"], spot["latitude"], spot["longitude"], f"{spot['displayRouteDesignator']} at {spot['displayCrossStreet']}, {spot['city']}", {"still": c["snapshotImageUrl"]}


def lake_county(owner):
    for row, lat, lng in layer("https://services2.arcgis.com/aIrBD8yn1TDTEXoz/ArcGIS/rest/services/TrafficCamerasTM_Public/FeatureServer/0", "SnapShot LIKE '%lakecountypassage%'"):
        yield slug(row["SnapShot"].split("/")[-1][:-4]), lat, lng, f"{row['CameraLocation']} ({row['CameraDirection']})", {"still": row["SnapShot"]}


def delaware(owner):
    for c in ask("https://tmc.deldot.gov/json/videocamera.json")["videoCameras"]:
        if c["enabled"] and c["status"] == "Active":
            yield c["id"], c["lat"], c["lon"], c["title"], {"video": c["urls"]["m3u8s"]}


def maryland(owner):
    for row, lat, lng in layer("https://chartimap1.sha.maryland.gov/arcgis/rest/services/CHART/Cameras/MapServer/0"):
        if row["hlsurl"]:
            yield row["ID"], lat, lng, row["location"], {"video": row["hlsurl"]}


def missouri(owner):
    seen = set()
    for c in ask("https://traveler.modot.org/timconfig/feed/desktop/StreamingCams2.json"):
        link = c.get("html") or ""
        if ".m3u8" in link and link not in seen and not c.get("err"):
            seen.add(link)
            yield slug(urllib.parse.unquote(link.split("/")[-2])), c["y"], c["x"], c["location"].replace("_", " "), {"video": link}


def virginia(owner):
    for row in ask("https://511.vdot.virginia.gov/services/511/map/layers/map/cams")["features"]:
        c, (lng, lat) = row["properties"], row["geometry"]["coordinates"][:2]
        if c.get("active") is not False and c.get("https_url"):
            if c.get("jurisdiction") != "Arlington County":  # that county's own rules don't allow it
                yield c["id"], lat, lng, c.get("description") or c["name"], {"video": c["https_url"]}


def nebraska(owner):
    for row, lat, lng in layer("https://giscat.ne.gov/dot/rest/services/HighwayCamerasDOT/MapServer/0", "Status='In Service' AND PhotoURL LIKE 'https://dot511%'"):
        name = slug(row["PhotoURL"].split("/")[-1][:-4])
        road = re.sub(r"^0+", "", row["route"] or "")
        yield name, lat, lng, row["location"] or " ".join(filter(None, [road and f"Route {road},", row["city"] or row["name"]])), {"still": row["PhotoURL"]}


def montana(owner):
    """The pictures' addresses change with every picture, so each round reads the page again. The places
    come from the Iowa Environmental Mesonet's list of Montana's road weather stations."""
    spots = json.loads((HERE / "montana.json").read_text())
    page = get("https://app.mdt.mt.gov/atms/public/cameras", timeout=60, most=20_000_000)[0].decode("utf-8", "replace")
    seen = set()
    for link, code, number, way in re.findall(r'src="(https://mdt\.mt\.gov/[^"]+?-(\d{6})-(\d\d)-[\d-]+\.jpg)"\s+alt="([^"]*?) - ', page):
        name = f"{code}-{number}"
        if code in spots and name not in seen and "orizon" not in way:
            seen.add(name)
            place, road, lat, lng = spots[code]
            yield name, lat, lng, f"{place}, {road} ({way.split(' Elev')[0]})", {"still": link}


def welcome(links):
    """Which hosts let programs read these addresses, going by their robots.txt. No such file means no such rule."""
    rules, fine = {}, set()
    for link in links:
        host = "/".join(link.split("/")[:3])
        if host not in rules:
            rules[host] = urllib.robotparser.RobotFileParser()
            try:
                rules[host].parse(get(f"{host}/robots.txt", timeout=10, most=500_000)[0].decode("utf-8", "replace").splitlines())
            except Exception:
                rules[host].allow_all = True
        if rules[host].can_fetch(AGENT, link):
            fine.add(link)
    return fine


OWNERS = {f.__name__.replace("_", "-"): f for f in (
    caltrans, wsdot, oregon, seattle, redmond, issaquah, sammamish, kirkland, colorado, colorado_springs,
    loveland, utah, new_mexico, austin, texas, north_dakota, south_dakota, minnesota, missouri, alabama, indiana,
    lake_county, delaware, maryland, virginia, nebraska, montana)}


CHANGES = ("montana",)  # owners whose pictures get a new address each time
STUCK = ("oregon-710",)  # shows a picture from months ago, with today's date above it


def ask_owner(name):
    """One owner's cameras: {name: camera}"""
    rows, found = list(OWNERS[name](None)), {}
    fine = welcome({address for row in rows for address in row[4].values()})
    for code, lat, lng, place, links in rows:
        way = next((w for w in ("still", "packed", "video") if links.get(w) in fine), None)
        if way and abs(float(lat)) > 1 and abs(float(lng)) > 1 and f"{name}-{slug(code)}" not in STUCK:
            found[f"{name}-{slug(code)}"] = {"owner": name, "place": " ".join(str(place).split()),
                                             "lat": round(float(lat), 5), "lng": round(float(lng), 5), way: links[way]}
    return found


def fresh(before, again):
    """The list of cameras: all of it asked again, or only what changes with every picture.
    An owner that doesn't answer keeps its list from before."""
    out = dict(before)
    names = [n for n in OWNERS if again or not before or n in CHANGES]
    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        for name, job in {n: pool.submit(ask_owner, n) for n in names}.items():
            try:
                found = job.result()
                if not found:
                    raise ValueError("an empty list")
                out = {k: c for k, c in out.items() if c["owner"] != name} | found
                print(f"{name}: {len(found)} cameras")
            except Exception as problem:
                print(f"{name}: {type(problem).__name__}: {problem}")
    return dict(sorted(out.items()))


if __name__ == "__main__":
    pathlib.Path(sys.argv[1]).write_text(json.dumps(fresh({}, True), separators=(",", ":")))
