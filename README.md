# Snow Glance

Open it here: <https://bell-kevin.github.io/snow-glance/>

A free live map of snowy roads. States put thousands of cameras along their roads and share the pictures with everyone. Every one to three hours, this project looks at a new picture from each one and marks the road **snowy**, **wet**, **dry** or **can't tell**. It runs in the browser on any phone, tablet or computer. There's nothing to install, no sign-in, no ads and no tracking, and it's free and open source.

> **It's a computer's guess from a picture, and it can be wrong. Never rely on it for your safety.** It sees one spot, not the whole road, and a picture can't show black ice. Check your state's road report before you go. Each camera on the map links to it.

| The whole country | Montana, as a list | Colorado, in dark colors |
| --- | --- | --- |
| ![The map on a phone: 103 of 19,343 cameras look snowy](docs/pictures/country.webp) | ![The list on a phone, with the snowy roads first](docs/pictures/list.webp) | ![The map on a phone in dark colors](docs/pictures/dark.webp) |

![The map on a phone held sideways](docs/pictures/sideways.webp)

The live site in the night of January 1, 2027.

## How to use it

1. **Look around.** Move the map, tap the arrow to see the roads near you, or type a town or ZIP code. The card says how many cameras in view look snowy.
2. **Tap a mark.** You see what the road looks like, when the picture was taken, how cold it is nearby, and where to find the picture itself and the state's road report.
3. **Hide what you don't need.** Tap **Snowy**, **Wet**, **Dry** or **Can't tell** to hide or show those marks. **List** puts the snowy ones first.

A mark fades once its picture is two hours old, and after eight hours it's gone. Light, dark and automatic colors are behind the **i**. Please don't use it while driving.

## How often it's right

It was tried on pictures from cameras it had never seen: 2,234 pictures from 1,855 cameras, each judged by a version that hadn't learned from that camera.

| | Clear pictures | Answered | Right, of those | Snowy roads found |
| --- | --- | --- | --- | --- |
| By day | 883 | 683 (77%) | 651 (95%) | 153 of 190 |
| At night | 913 | 709 (78%) | 682 (96%) | 70 of 106 |
| Together | 1,796 | 1,392 (78%) | 1,333 (96%) | 223 of 296 |

- **When it says snowy,** it's right 91% of the time (223 of 244). The page says "Looks snowy" when it's at least 80% sure and "May be snowy" when it isn't. Across all its answers, "looks" was right 96% of the time and "may be" 82%.
- **Of the 73 snowy roads it missed,** it couldn't tell for 64, called 8 dry and 1 wet.
- **On the live map,** in the night of January 1, it was checked on 181 more cameras it had never learned from. Of the clear ones it answered 101 and got 93 right (92%). Seven of the eight misses were dry roads called wet, so it now has to be surer before it says wet.
- **By daylight,** the next morning, it called 24 roads in six mountain and plains states snowy, and only one was. Nineteen were plowed roads with snow beside them, and four were too hard to judge. So it learned from pictures of those states, and was checked again on 313 new pictures from six western states: of 54 roads it called snowy, 31 were, 11 weren't, and 12 were too hard to judge. It has learned from those too. Judged by a version that hadn't met the camera, 33 of 37 are right there now.
- **A last check,** later that morning, was on 1,512 cameras in eight states that it had never learned from. Of 144 of those pictures sorted by eye, it answered 81 clear ones and got 77 right (95%). It called four snowy: one was, two were plowed roads with snow beside them, and one showed no road.
- **At night** about a third of the pictures are too dark, foggy or blurry for anyone to tell (147 of 480 picked at random on one cold night). It says "can't tell" for nearly all of those.

**Who decided what was right:** Claude, the AI that wrote this, looked at 2,653 pictures one by one without knowing what the model said, and set 580 aside because it couldn't decide itself. Six researchers sorted the 161 pictures from New York, and those count where at least four agreed. So the hardest pictures aren't in the table, and how sure it has to be was picked with these same pictures. In real life it will do a little worse.

**What it finds hard:**

- **Plowed roads with snow left in streaks,** above all on wide highways seen from far away. A version that had never met any camera in New York found only 22 of 62 snowy roads there and called 18 of them dry. Once it had learned from other cameras there, it found 41 and called 1 dry. Expect the same kind of slip in places it hasn't learned from yet.
- **Snowy roads by day outside Iowa and New York.** Of its 190 pictures with snow on the road by day, 148 come from those two states, and the others from the West. At night it was tried on live cameras in 18 states.
- **Thin ice.** Nobody can see that in a picture, and neither can it.

## How it works

Everything runs on GitHub's free machines and pages. No keys, accounts or paid services are involved.

1. A [workflow](.github/workflows/roads.yml) asks each owner for its list of cameras, then for a new picture from each camera, one a second at most. Most cold places come up about once an hour. Warm ones, and those in the states with the most cameras, take up to three.
2. Two open picture models turn each picture into numbers, and a small part taught for this project turns those into an answer. Where it's mild, it has to be surer before it says snowy.
3. Two small files go to the [road-data](https://github.com/bell-kevin/snow-glance/tree/road-data) branch. The site fetches those, and the next round starts about 40 minutes later.

[cameras/README.md](cameras/README.md) has the details.

**What's kept:** for each camera, when its last picture was taken, four numbers that say how snowy, wet, dry or unclear it looked, and a short fingerprint so the same picture isn't read twice. Pictures are read in memory and thrown away. Nothing about people, faces, plates or single cars is looked for.

**What the site learns about you:** nothing. Your location stays on your phone. The map's servers and GitHub do see your internet address and the area you're looking at, the way every website does. So does a camera's owner when you open one that shows its picture.

## Where the cameras are

About 23,000 cameras in 19 states, as of January 2027. At any moment some of them are broken or show an old picture, and those aren't on the map.

| State | Cameras | | State | Cameras |
| --- | --- | --- | --- | --- |
| Texas | 4,033 | | Missouri | 768 |
| California | 3,459 | | Alabama | 620 |
| Washington | 2,163 | | Maryland | 554 |
| Minnesota | 1,967 | | Nebraska | 552 |
| Virginia | 1,684 | | Delaware | 380 |
| Illinois (Lake County) | 1,575 | | Montana | 369 |
| Colorado | 1,277 | | New Mexico | 183 |
| Utah | 1,184 | | South Dakota | 173 |
| Oregon | 1,173 | | | |
| North Dakota | 806 | | | |
| Indiana | 792 | | | |

Other states keep their cameras behind a key or a sign-in, or their rules don't allow this, so they're left out. [owners.json](cameras/owners.json) has every owner, its rules and its road report. If you run one of these cameras and want it left out or credited another way, please [open an issue](https://github.com/bell-kevin/snow-glance/issues).

## Where the rest comes from

| What | Source |
| --- | --- |
| Temperatures | National Weather Service, Aviation Weather Center, public domain |
| The map | [OpenFreeMap](https://openfreemap.org), © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors |
| Towns and ZIP codes | U.S. Census Bureau, public domain |
| The picture models | [CLIP ViT-B/32](https://huggingface.co/Xenova/clip-vit-base-patch32) by OpenAI, MIT License, and [DINOv2 small](https://huggingface.co/Xenova/dinov2-small) by Meta, Apache License 2.0 |
| Pictures it learned from | The [Iowa Environmental Mesonet](https://mesonet.agron.iastate.edu/)'s archive of road cameras, public domain, and live pictures from the cameras above, which weren't kept |
| Pictures it was also tested on | [New York road cameras sorted by six researchers](https://zenodo.org/records/15257486), CC BY 4.0 |
| Camera lists, and parts of the code | [Nine Tenths](https://github.com/bell-kevin/nine-tenths), the gas price map that uses the same cameras |

## Running it yourself

You need Node.js 22.18 or newer.

```bash
npm ci          # install exactly what package-lock.json lists
npm run dev     # start a local server with live reload
npm test        # run the rules tests
npm run build   # type check, then build the site into dist/
```

For your own copy on GitHub: fork it, turn on its workflows, choose **GitHub Actions** under **Settings, Pages**, and start **Look at the roads** once from the Actions tab. To keep the rounds coming without gaps, add an environment named `camera-pause` with a wait timer of 40 minutes.

## License

[GNU Affero General Public License v3.0](LICENSE). Made by [Kevin Bell](https://bell-kevin.github.io/).
