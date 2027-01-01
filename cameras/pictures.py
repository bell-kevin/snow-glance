"""Gets one picture from a public road camera, in memory only.

Most cameras have a still picture at an open address. Some only have a live video.
For those it takes the newest few seconds and keeps one frame.
"""
import base64
import email.utils
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request

import cv2
import numpy as np

AGENT = "road-surface-reader/1.0"
MOST = 8_000_000  # bytes


class NotNew(Exception):
    """The owner says that nothing has changed since the last look."""


def get(url, timeout=20, most=MOST, headers=None):
    """What's at an address, and its headers. It gives up on an answer that only trickles in."""
    request = urllib.request.Request(urllib.parse.quote(url, safe=":/?&=%@+,;~()'!*$#[]"), headers={"User-Agent": AGENT, **(headers or {})})
    end, data = time.monotonic() + 2 * timeout, bytearray()
    with urllib.request.urlopen(request, timeout=timeout) as answer:
        while len(data) < most and (part := answer.read1(min(65536, most - len(data)))):
            data += part
            if time.monotonic() > end:
                raise TimeoutError("too slow")
        return bytes(data), answer.headers


def decode(data):
    return cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)


def picture(camera):
    """The camera's newest picture, or None. Where there's a video and a still, the still is for when the video fails."""
    if "video" in camera:
        try:
            found = frame(camera["video"])
        except Exception:
            if "still" not in camera:
                raise
            found = None
        if found is not None:
            return found
    if "still" in camera:
        return decode(get(camera["still"])[0])
    if "packed" in camera:  # a picture inside an answer in JSON
        answer = json.loads(get(camera["packed"])[0])
        return decode(base64.b64decode(answer["snippet"].split(",")[-1])) if answer.get("snippet") else None
    return None


def newest(camera, mark=None):
    """The newest picture, what to ask with next time, and when it was taken, as far as the owner says.
    An owner that says "not new" needn't send the picture at all."""
    if "still" not in camera:
        seen = picture(camera)
        if seen is None:
            raise ValueError("no picture")
        return seen, None, None
    asked = {} if not mark else {"If-None-Match": mark[1:]} if mark[0] == "e" else {"If-Modified-Since": mark[1:]}
    try:
        data, headers = get(camera["still"], headers=asked)
    except urllib.error.HTTPError as problem:
        if problem.code == 304:
            raise NotNew from None
        raise
    seen = decode(data)
    if seen is None or min(seen.shape[:2]) < 80:
        raise ValueError("no picture")
    tag, changed = headers.get("ETag"), headers.get("Last-Modified")
    taken = None
    if changed:
        try:
            taken = int(email.utils.parsedate_to_datetime(changed).timestamp())
        except ValueError:
            pass
    return seen, "e" + tag if tag else "m" + changed if changed else None, taken


def lines(url, timeout=20):
    text = get(url, timeout=timeout, most=200_000)[0].decode("utf-8", "replace")
    if not text.lstrip().startswith("#EXTM3U"):
        raise ValueError("not a playlist")
    return [line.strip() for line in text.splitlines() if line.strip()]


def frame(url, timeout=20):
    """One frame of a live video, or None."""
    found = frames(url, 12, timeout)
    return found[0] if found else None


def frames(url, most=400, timeout=20):
    """The twelfth and the last frame of a live video: its playlist, the sharpest version of it, and that one's newest piece."""
    for _ in range(3):
        playlist = lines(url, timeout)
        kinds = [(int(part.split("=")[1]) if "=" in part else 0, playlist[i + 1])
                 for i, line in enumerate(playlist[:-1]) if line.startswith("#EXT-X-STREAM-INF")
                 for part in [next((p for p in line.replace(":", ",").split(",") if p.strip().startswith("BANDWIDTH")), "")]]
        if not kinds:
            break
        url = urllib.parse.urljoin(url, max(kinds)[1])
    pieces = [line for line in playlist if not line.startswith("#")]
    if not pieces:
        return []
    data = get(urllib.parse.urljoin(url, pieces[-1]), timeout=timeout)[0]
    head = next((line.split('"')[1] for line in playlist if line.startswith("#EXT-X-MAP")), None)
    if head:
        data = get(urllib.parse.urljoin(url, head), timeout=timeout)[0] + data
    memory = os.memfd_create("film")  # a file that only ever exists in memory
    try:
        with open(memory, "wb", closefd=False) as file:
            file.write(data)
        film = cv2.VideoCapture(f"/proc/self/fd/{memory}", cv2.CAP_FFMPEG)
        early = late = None
        for i in range(most):
            good, found = film.read()
            if not good:
                break
            late = found
            if i < 12:  # the first frames of a piece can be gray
                early, count = found, i
        film.release()
        return [] if early is None else [early] if i - count < 30 else [early, late]
    finally:
        os.close(memory)
