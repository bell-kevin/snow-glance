"""python -m unittest discover -s cameras   (no camera is asked for anything)"""
import contextlib
import json
import pathlib
import tempfile
import time
import unittest
import unittest.mock

import numpy as np

import round as rounds
import weather
from look import EYES, SIZE, Look, plain, views

HERE = pathlib.Path(__file__).parent
CAMERA = {"lat": 41.0, "lng": -99.0, "place": "Route 1 at Mile 2", "owner": "south-dakota", "still": "https://example.org/1.jpg", "cold": True}
OWNERS = {o["id"]: o for o in json.loads((HERE / "owners.json").read_text())["owners"]}
SNOW, WET, DRY, DARK = [0.9, 0.05, 0.03, 0.02], [0.02, 0.9, 0.06, 0.02], [0.02, 0.06, 0.9, 0.02], [0.05, 0.05, 0.1, 0.8]
FREEZING, WARM = [(10, -4.0, "", 300)] * 3, [(10, 15.0, "", 300)] * 3


def picture(seed):
    return np.random.default_rng(seed).integers(0, 255, (240, 352, 3), np.uint8)


class Rounds(unittest.TestCase):
    def test_cold_cameras_every_round_and_mild_ones_every_three_hours(self):
        cameras = {"cold": {**CAMERA}, "mild": {**CAMERA, "cold": False}, "long-ago": {**CAMERA, "cold": False}, "new": {**CAMERA, "cold": False}}
        state = {"cold": {"tried": 99_000}, "mild": {"tried": 98_000}, "long-ago": {"tried": 80_000}}
        self.assertEqual(rounds.due(cameras, state, 100_000), ["new", "long-ago", "cold"])

    def test_where_snow_was_seen_it_keeps_looking(self):
        self.assertEqual(rounds.due({"a": {**CAMERA, "cold": False}}, {"a": {"tried": 99_000, "snow": 90_000}}, 100_000), ["a"])

    def test_a_broken_camera_is_asked_less_often(self):
        self.assertEqual(rounds.due({"a": CAMERA, "b": CAMERA}, {"a": {"tried": 95_000, "failed": 3}, "b": {"tried": 95_000, "failed": 2}}, 100_000), ["b"])

    def test_cold_at_any_station_or_snow_falling_counts(self):
        self.assertTrue(rounds.is_cold([(1, 9.0, "", 0), (30, 3.0, "", 0)]))
        self.assertTrue(rounds.is_cold([(1, 5.0, "-SN", 0)]))
        self.assertFalse(rounds.is_cold(WARM))

    def test_the_same_picture_again_keeps_its_old_time(self):
        was = {}
        rounds.note(was, SNOW, picture(1), None, 1000)
        rounds.note(was, SNOW, picture(1), None, 5000)
        self.assertEqual(was["at"], 1000)
        rounds.note(was, DRY, picture(2), None, 6000)
        self.assertEqual((was["at"], was["snow"]), (6000, 1000))

    def test_an_owner_may_say_when_it_was_taken(self):
        was = {}
        rounds.note(was, DRY, picture(1), 700, 1000)
        self.assertEqual(was["at"], 700)

    def files(self, states, near=FREEZING, **more):
        cameras = {k: {**CAMERA, **more} for k in states}
        return rounds.files(cameras, OWNERS, states, {k: near for k in cameras}, 100_000)

    def test_the_two_files(self):
        listed, now = self.files({"a": {"print": "1", "at": 99_400, "p": SNOW}, "b": {"print": "2", "at": 99_940, "p": WET}, "c": {"print": "3", "at": 100_000, "p": DARK}})
        self.assertEqual((now["look"], now["ago"], now["celsius"]), ("sw?", [10, 1, 0], [-4.0, -4.0, -4.0]))
        self.assertEqual(listed["list"], now["list"])
        self.assertEqual(listed["cameras"][0], ["a", 41.0, -99.0, "Route 1 at Mile 2", "south-dakota", "https://example.org/1.jpg"])

    def test_old_pictures_disappear(self):
        self.assertEqual(self.files({"a": {"print": "1", "at": 100_000 - rounds.KEEP - 1, "p": SNOW}})[1]["look"], "-")

    def test_a_notice_in_place_of_a_picture_says_nothing(self):
        self.assertEqual(self.files({k: {"print": "same", "at": 99_000, "p": DRY} for k in "abc"})[1]["look"], "---")

    def test_a_picture_is_linked_only_where_the_owner_allows_it(self):
        self.assertEqual(self.files({"a": {}}, owner="texas")[0]["cameras"][0][5], "")


class Machines(unittest.TestCase):
    def test_every_camera_has_one_machine(self):
        names = [f"owner-{i}" for i in range(1000)]
        shares = [[n for n in names if rounds.mine(n, part, 2)] for part in (0, 1)]
        self.assertEqual(sorted(shares[0] + shares[1]), sorted(names))
        self.assertTrue(all(400 < len(s) < 600 for s in shares))

    def test_the_shares_become_one_and_a_machine_that_failed_changes_nothing(self):
        with tempfile.TemporaryDirectory() as folder:
            folder, at = pathlib.Path(folder), int(time.time())
            camera = {k: v for k, v in CAMERA.items() if k != "cold"}
            old = {"print": "0", "at": at - 7000, "p": WET}
            rounds.write(folder, "list.json", {"made": 1, "cameras": {"a": camera, "b": camera}})
            rounds.write(folder, "state.json", {"a": old, "b": old, "gone": old})
            rounds.write(folder, "part-0.json", {"list": {"made": 2, "cameras": {"a": camera, "b": camera, "new": camera}}, "state": {"a": {"print": "1", "at": at, "p": DRY}}})
            with unittest.mock.patch.object(rounds, "weather_near", lambda cameras: {n: FREEZING for n in cameras}), contextlib.redirect_stdout(None):
                rounds.put_together(folder)
            self.assertEqual(rounds.read(folder, "now.json")["look"], "dw-")
            self.assertEqual(set(rounds.read(folder, "state.json")), {"a", "b"})
            self.assertEqual(rounds.read(folder, "list.json")["made"], 2)
            self.assertFalse(list(folder.glob("part-*")))


class Looks(unittest.TestCase):
    def test_clear_answers(self):
        self.assertEqual([Look.decide(p, FREEZING)[0] for p in (SNOW, WET, DRY, DARK)], ["s", "w", "d", "?"])

    def test_too_close_to_call(self):
        self.assertEqual(Look.decide([0.4, 0.3, 0.3, 0.0], FREEZING)[0], "?")
        self.assertEqual(Look.decide([0.05, 0.05, 0.65, 0.25], FREEZING)[0], "d")
        self.assertEqual(Look.decide([0.65, 0.05, 0.2, 0.1], FREEZING)[0], "?")  # snow and water have to be surer
        self.assertEqual(Look.decide([0.05, 0.7, 0.2, 0.05], FREEZING)[0], "?")
        self.assertEqual(Look.decide([0.25, 0.05, 0.65, 0.05], FREEZING)[0], "?")  # and so does dry, where it may be snow

    def test_no_snow_where_it_is_warm(self):
        self.assertEqual(Look.decide(SNOW, WARM)[0], "?")
        self.assertEqual(Look.decide(SNOW, [(10, 15.0, "", 0), (40, 3.0, "", 2000)])[0], "s")  # a cold mountain nearby
        self.assertEqual(Look.decide(DRY, WARM)[0], "d")

    def test_three_square_views(self):
        for shape in ((240, 352, 3), (1080, 1920, 3), (500, 300, 3)):
            self.assertEqual([v.shape for v in views(np.zeros(shape, np.uint8))], [(SIZE, SIZE, 3)] * 3)

    def test_the_second_model_is_for_snow_water_and_doubt(self):
        self.assertEqual([plain(p) for p in (SNOW, WET, DRY, DARK, [0.3, 0.0, 0.7, 0.0])], [False, False, True, True, False])

    def test_the_models_are_pinned(self):
        for eye in EYES:
            self.assertRegex(eye["url"], r"/resolve/[0-9a-f]{40}/")
            self.assertRegex(eye["sha256"], r"^[0-9a-f]{64}$")


class Lists(unittest.TestCase):
    def test_every_owner_has_what_the_site_needs(self):
        import catalog
        self.assertEqual(set(OWNERS), set(catalog.OWNERS))
        for o in OWNERS.values():
            self.assertTrue(o["roads"].startswith("https://") and o["link"].startswith("https://"), o["id"])
            self.assertIn(o["show"], ("picture", "link", "page", "no"))

    def test_closest_weather(self):
        near = weather.near([(41, -99, -1.0, "", 0), (41.5, -99, 2.0, "", 0), (45, -99, 9.0, "", 0), (20, -99, 9.0, "", 0)], 41.1, -99)
        self.assertEqual([t for _, t, _, _ in near], [-1.0, 2.0, 9.0])


if __name__ == "__main__":
    unittest.main()
