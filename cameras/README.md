# Reading roads from public cameras

This folder looks at public road cameras and writes down which roads look snowy, wet or dry. A [workflow](../.github/workflows/roads.yml) runs it on GitHub's free machines. No keys, accounts or paid services.

## One round

1. **The list.** [catalog.py](catalog.py) asks each owner for its list of cameras, once a day. [owners.json](owners.json) has every owner, what their rules say about this, and their own road report.
2. **The weather.** [weather.py](weather.py) fetches one small file from the National Weather Service with the latest reading from every airport. Where it's 39°F or colder, or where snow or ice is falling, cameras are looked at every round. Elsewhere it's every three hours, because there's little to find.
3. **The pictures.** [round.py](round.py) takes one picture a second at most from each owner, and asks for it only if it's new. A picture stays in memory for the second or so it takes to read it. None is saved.
4. **The answer.** [look.py](look.py) says what's on the road: snowy, wet, dry or can't tell. Two open picture models turn the picture into numbers, and a small part taught for this turns those into an answer. It has to be surer before it says snowy or wet than before it says dry, because most roads are dry at any moment and false alarms would soon outnumber the real ones. Where it's mild, snow gets less likely: the warmer the coldest of the three closest weather stations is, the surer the picture has to be.
5. **The files.** Two small files go to the [road-data](https://github.com/bell-kevin/snow-glance/tree/road-data) branch, where the site fetches them. The branch always holds one commit, so there's no history of anything.

Two machines share the cameras. A round takes about half an hour, and the next one starts about 40 minutes after it ends. If there's more to look at than one round can do, the cameras that waited longest come first. One that failed three times in a row is asked only every six hours.

## What's kept

For each camera: when its last picture was taken, four numbers that say how snowy, wet, dry or unclear it looked, and a short fingerprint of the picture so the same one isn't read twice. The fingerprint can't be turned back into a picture. Nothing about people, faces, plates or single cars is looked for or written down.

## What the site says and when

- **Snowy** means snow, slush or ice on the part people drive on, also when the wheel tracks are bare.
- **Wet** means no snow on the road, but it shines.
- **Dry** means a bare road, also with snow beside it.
- **Can't tell** means too dark, foggy, blurry or blocked, no road in view, or an answer that's too close to call.
- **Looks** is for answers it's at least 80% sure of, and **may be** for the rest.

A mark fades once its picture is two hours old and disappears after eight. The time comes from the owner where it says when the picture was taken. A camera that has sent the same picture for hours drops out by itself, and so does a notice such as "not available", which shows up as the same picture from several cameras.

## The files

`cameras.json`: `{v, list, owners, cameras}`. Each camera is `[id, latitude, longitude, place, owner, picture]`; the picture's address is empty where an owner doesn't want it linked.

`now.json`: `{v, made, list, look, sure, ago, celsius}`. The nth character or number belongs to the nth camera. `look` is `s` snowy, `w` wet, `d` dry, `?` can't tell or `-` no recent picture. `sure` runs from 0 to 9. `ago` is the picture's age in minutes when the file was made. `celsius` is the closest weather station's temperature.

`list.json` and `state.json` are this folder's own notes between rounds.

## Running it yourself

```bash
pip install -r cameras/requirements.txt
python cameras/round.py roads 5     # five minutes' worth, into a folder named roads
python -m unittest discover -s cameras
```

## For camera owners

If you run one of these cameras and want it left out, or want a credit changed, please [open an issue](https://github.com/bell-kevin/snow-glance/issues) and it will be done.
