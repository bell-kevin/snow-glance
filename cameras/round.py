"""One round: takes the newest picture from each camera that's due, asks look.py what's on the road, and writes
the two small files that the site reads (src/data.ts has their shape).

  python cameras/round.py <folder with the last round's files> [minutes]             the whole of it, or
  python cameras/round.py <folder> <minutes> <which machine> <how many>              one machine's share, and then
  python cameras/round.py <folder> together                                          the shares become one

At most one picture a second from each owner. Pictures stay in memory and are gone once read.
"""
import collections
import hashlib
import json
import os
import pathlib
import queue
import sys
import threading
import time
import zlib

import cv2

import catalog
import weather
from look import Look
from pictures import NotNew, newest

HERE = pathlib.Path(__file__).parent
PAUSE = 1.0  # seconds between two pictures from one owner, all machines together
REFUSED = 25  # failures in a row, until an owner is left alone for this round
COLD = 4.0  # degrees C at any of the closest stations: snow is possible, so look every round
FALLING = ("SN", "PL", "FZ", "SG", "GS", "IC")
MILD = 3 * 3600  # seconds between two looks where it's too warm for snow
DAY = 86400
LIST_AGE = 20 * 3600
KEEP = 8 * 3600
LETTERS = "swd?"


def is_cold(near):
    return any(c <= COLD or any(f in sky for f in FALLING) for _, c, sky, _ in near)


def due(cameras, state, at):
    """The cameras to look at now, those that waited longest first."""
    out = []
    for name, camera in cameras.items():
        last = state.get(name, {})
        wait = 0 if camera["cold"] or last.get("snow", 0) > at - DAY else MILD - 600
        if last.get("failed", 0) >= 3:  # broken for a while
            wait = max(wait, 2 * MILD)
        if at - last.get("tried", 0) >= wait:
            out.append((last.get("tried", 0), name))
    return [name for _, name in sorted(out)]


def fetch_all(cameras, names, state, end, done, problems, pause=PAUSE):
    by_owner = {}
    for name in names:
        by_owner.setdefault(cameras[name]["owner"], []).append(name)

    def fetch(mine):
        failed = 0
        for name in mine:
            start = time.time()
            if start > end or failed >= REFUSED:
                break
            was = state.setdefault(name, {})
            was["tried"] = int(start)
            try:
                seen, mark, taken = newest(cameras[name], was.get("mark"))
                failed = was["failed"] = 0
                done.put((name, seen, mark, taken))
            except NotNew:
                failed = was["failed"] = 0
            except Exception as problem:  # a broken camera is normal
                failed += 1
                was["failed"] = was.get("failed", 0) + 1
                problems[cameras[name]["owner"]].append(f"{type(problem).__name__} {problem}"[:60])
            time.sleep(max(0, pause - (time.time() - start)))

    threads = [threading.Thread(target=fetch, args=(mine,)) for mine in by_owner.values()]
    for t in threads:
        t.start()
    return threads


def note(was, answer, seen, taken, at):
    """Writes down what one picture shows. A picture with nothing new says nothing new."""
    small = cv2.resize(seen, (64, 36), interpolation=cv2.INTER_AREA)
    print_ = hashlib.sha1(small.tobytes()).hexdigest()[:12]
    if print_ == was.get("print"):
        return
    was.update(print=print_, at=min(at, taken or at), p=[round(float(v), 2) for v in answer])
    if answer[0] >= 0.5:
        was["snow"] = at


def files(cameras, owners, state, near, at):
    """cameras.json and now.json"""
    rows, look, sure, ago, celsius = [], [], [], [], []
    shared = {}
    for name in cameras:  # the same picture from several cameras is a notice, such as "not available"
        if p := state.get(name, {}).get("print"):
            shared[p] = shared.get(p, 0) + 1
    for name, c in cameras.items():
        was = state.get(name, {})
        rows.append([name, round(c["lat"], 4), round(c["lng"], 4), c["place"], c["owner"], c["still"] if "still" in c and owners[c["owner"]]["show"] != "no" and c["owner"] != "montana" else ""])
        fresh = "p" in was and was["at"] > at - KEEP and shared.get(was["print"], 0) < 3
        if not fresh:
            look.append("-"), sure.append("0"), ago.append(0), celsius.append(None)
            continue
        letter, share = Look.decide(was["p"], near[name])
        look.append(letter)
        sure.append(str(min(9, int(share * 10))))
        ago.append(max(0, round((at - was["at"]) / 60)))
        celsius.append(round(near[name][0][1], 1) if near[name] and near[name][0][0] < 60 else None)
    shown = {k: {f: v[f] for f in ("name", "state", "link", "roads", "show", "credit") if v.get(f)} for k, v in owners.items()}
    body = {"owners": shown, "cameras": rows}
    version = hashlib.sha1(json.dumps(body, sort_keys=True).encode()).hexdigest()[:10]
    return {"v": 1, "list": version, **body}, {"v": 1, "made": at, "list": version, "look": "".join(look), "sure": "".join(sure), "ago": ago, "celsius": celsius}


def read(folder, name):
    path = folder / name
    return json.loads(path.read_text()) if path.exists() else {}


def write(folder, name, body):
    (folder / name).write_text(json.dumps(body, separators=(",", ":"), ensure_ascii=False))


def weather_near(cameras):
    """The closest weather stations of each camera. Without the weather every camera counts as cold."""
    try:
        air = weather.stations()
    except Exception as problem:
        print("No weather:", problem)
        air = []
    return {name: weather.near(air, c["lat"], c["lng"]) for name, c in cameras.items()}


def mine(name, part, parts):
    """Each machine has its own cameras, the same ones every time."""
    return zlib.crc32(name.encode()) % parts == part


def look_around(folder, minutes, part, parts):
    """One machine's share of a round. It goes in part-<n>.json, for put_together."""
    start = time.time()
    saved, state = read(folder, "list.json"), read(folder, "state.json")
    # One machine asks for the lists once a day, so that no owner gets the same question twice.
    again = part == 0 and saved.get("made", 0) < start - LIST_AGE
    cameras = catalog.fresh(saved.get("cameras", {}), again)
    near = weather_near(cameras)
    for name, c in cameras.items():
        c["cold"] = not near[name] or is_cold(near[name])
    names = due({n: c for n, c in cameras.items() if mine(n, part, parts)}, state, int(start))
    print(f"{len(cameras)} cameras, {sum(c['cold'] for c in cameras.values())} in the cold, {len(names)} due here")

    done, look, problems = queue.Queue(maxsize=64), Look(), collections.defaultdict(list)
    fetchers = fetch_all(cameras, names, state, start + minutes * 60, done, problems, PAUSE * parts)
    count, lock = [0], threading.Lock()

    def work():
        while (job := done.get()) is not None:
            name, seen, mark, taken = job
            try:
                answer = look(seen)
                with lock:
                    state[name]["mark"] = mark
                    note(state[name], answer, seen, taken, int(time.time()))
                    count[0] += 1
            except Exception as problem:
                print(name, type(problem).__name__, problem)

    workers = [threading.Thread(target=work) for _ in range(os.cpu_count())]  # one core each is the fastest
    for t in workers:
        t.start()
    for t in fetchers:
        t.join()
    for _ in workers:
        done.put(None)
    for t in workers:
        t.join()

    for c in cameras.values():
        c.pop("cold")
    share = {"state": {n: v for n, v in state.items() if n in cameras and mine(n, part, parts)}}
    if part == 0:
        share["list"] = {"made": int(start) if again or not saved else saved["made"], "cameras": cameras}
    write(folder, f"part-{part}.json", share)
    for owner, failed in problems.items():
        print(f"{owner}: {len(failed)} didn't answer with a picture, mostly {collections.Counter(failed).most_common(1)[0][0]}")
    print(f"{count[0]} pictures in {time.time() - start:.0f} seconds")


def put_together(folder):
    """The machines' shares become the files that the site and the next round read."""
    listed, state = read(folder, "list.json"), read(folder, "state.json")
    shares = sorted(folder.glob("part-*.json"))
    for path in shares:  # a machine that failed leaves its cameras as they were
        share = json.loads(path.read_text())
        listed = share.get("list", listed)
        state.update(share["state"])
        path.unlink()
    if not shares or not listed:
        raise SystemExit("No machine looked at anything.")
    cameras = listed["cameras"]
    state = {k: v for k, v in state.items() if k in cameras}
    owners = {o["id"]: o for o in json.loads((HERE / "owners.json").read_text())["owners"]}
    places, now = files(cameras, owners, state, weather_near(cameras), int(time.time()))
    for name, body in {"list.json": listed, "state.json": state, "cameras.json": places, "now.json": now}.items():
        write(folder, name, body)
    said = {l: now["look"].count(l) for l in LETTERS}
    print(f"The map: {said['s']} snowy, {said['w']} wet, {said['d']} dry, {said['?']} can't tell")


def main(folder, minutes="30", part="1", parts="1"):
    folder = pathlib.Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    if minutes != "together":
        look_around(folder, float(minutes), int(part) - 1, int(parts))
    if minutes == "together" or parts == "1":
        put_together(folder)


if __name__ == "__main__":
    main(*sys.argv[1:])
