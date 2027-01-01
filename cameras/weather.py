"""The latest weather at every airport that reports it, from the National Weather Service's
Aviation Weather Center: one small file for the whole world, with no key."""
import csv
import gzip
import io
import math

from pictures import get

URL = "https://aviationweather.gov/data/cache/metars.cache.csv.gz"


def stations():
    """[(lat, lng, degrees C, present weather, meters above the sea)]"""
    text = gzip.decompress(get(URL, timeout=60)[0]).decode("utf-8", "replace")
    lines = text.splitlines()
    start = next(i for i, line in enumerate(lines) if line.startswith("raw_text,"))
    out = []
    for row in csv.DictReader(io.StringIO("\n".join(lines[start:]))):
        try:
            lat, lng = float(row["latitude"]), float(row["longitude"])
            if 17 < lat < 72 and -180 < lng < -60:
                out.append((lat, lng, float(row["temp_c"]), row["wx_string"] or "", float(row["elevation_m"] or 0)))
        except (ValueError, TypeError):
            pass
    return out


def near(all_of_them, lat, lng, most=3):
    """The closest stations: [(km, degrees C, weather, meters)]"""
    c = math.cos(math.radians(lat))
    return sorted((math.hypot((a - lat) * 111.3, (b - lng) * 111.3 * c), t, w, m) for a, b, t, w, m in all_of_them)[:most]
