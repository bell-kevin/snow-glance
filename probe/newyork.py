"""Pictures that six researchers sorted by hand (Sutter et al., CC BY 4.0, doi 10.5281/zenodo.15257486)."""
import subprocess, glob, os, openpyxl, collections
from common import *
subprocess.run("curl -sSL -o ny.zip https://zenodo.org/api/records/15257486/files/NYSDOT_quantitative_content_analysis.zip/content && mkdir ny && unzip -q ny.zip -d ny", shell=True, check=True)
pics = {os.path.basename(f).replace(":", "_"): f for f in glob.glob("ny/NYSDOT*/Images/**/*.jpg", recursive=True)}
keep = Keep("out"); miss = 0
def photo(p):  # each picture sits in a figure, with its name and the weather above it
    x = round((p.shape[1] - 426) / 2)
    return p[114:430, x + 2:x + 424]
w = openpyxl.load_workbook(glob.glob("ny/NYSDOT*/*.xlsx")[0], data_only=True)
for t in (1, 2, 3, 4):
    for r in list(w[f"trial{t}_labels"].iter_rows(values_only=True))[1:]:
        if not r[1]: continue
        f = pics.get(str(r[1]).replace(":", "_")); votes = [v for v in r[2:8] if isinstance(v, (int, float))]
        if f is None or not votes: miss += 1; continue
        keep.add(f"t{t}-{int(r[0])}", photo(cv2.imread(f)), {}, set="ny", votes=votes, file=str(r[1]))
keep.save(); print(len(keep.meta), "kept", miss, "missing", collections.Counter(collections.Counter(m["votes"]).most_common(1)[0][0] for m in keep.meta))
