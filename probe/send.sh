# send.sh <folder> <branch>: packs a folder, locks it with the public key, and puts it on a side branch of its own
set -e
F=$1; B=$2; P=$PWD/probe/pub.pem
rm -rf /tmp/send; mkdir /tmp/send; openssl rand -hex 32 > /tmp/k
tar -C "$F" -cf - . | openssl enc -aes-256-cbc -pbkdf2 -pass file:/tmp/k -out /tmp/send/all.enc
openssl pkeyutl -encrypt -pubin -inkey "$P" -in /tmp/k -out /tmp/send/k.enc; rm /tmp/k
cd /tmp/send; split -b 45M all.enc part-; rm all.enc; ls -l
git init -q -b "$B"; git config user.name "github-actions[bot]"; git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git add -A; git commit -qm "Test set, locked"; git push -q --force "https://x-access-token:${GH_TOKEN}@github.com/${GITHUB_REPOSITORY}" "$B"
