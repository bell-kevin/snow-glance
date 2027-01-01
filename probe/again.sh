# again.sh <shard> <shards> <models>: makes its own key, waits for the labelled pictures locked with it, and sends the numbers back
set -e
I=$1; N=$2; U="https://x-access-token:${GH_TOKEN}@github.com/${GITHUB_REPOSITORY}"
openssl genrsa -out /tmp/mine.pem 3072 2>/dev/null; mkdir /tmp/key; openssl rsa -in /tmp/mine.pem -pubout -out /tmp/key/pub.pem 2>/dev/null
( cd /tmp/key; git init -q -b key-$I; git config user.name "github-actions[bot]"; git config user.email "41898282+github-actions[bot]@users.noreply.github.com"; git add -A; git commit -qm "A key for one run"; git push -q --force "$U" key-$I )
bash probe/models2.sh
for t in $(seq 200); do if git fetch -q --depth 1 "$U" load-$GITHUB_RUN_ID 2>/dev/null; then break; fi; sleep 5; done
mkdir /tmp/load; git archive FETCH_HEAD | tar -x -C /tmp/load; openssl pkeyutl -decrypt -inkey /tmp/mine.pem -in /tmp/load/k$I.enc -out /tmp/k
mkdir out; cat /tmp/load/part-* | openssl enc -d -aes-256-cbc -pbkdf2 -pass file:/tmp/k | tar -x -C out
python3 - <<P
import json; m=json.load(open("out/meta.json")); json.dump(m[$I-1::$N],open("out/meta.json","w")); print(len(m[$I-1::$N]))
P
python probe/feats.py 20 $3
bash probe/send.sh feat feat-all-$I
