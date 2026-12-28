#!/bin/sh
# 只保留遊戲會用到的字 → public/assets/font.woff2（改了文案就重跑 npm run fonts）
set -e
cd "$(dirname "$0")/.."
SRC=.cache/ChironGoRoundTC.ttf
[ -f "$SRC" ] || { mkdir -p .cache; curl -sL -o "$SRC" "https://raw.githubusercontent.com/google/fonts/main/ofl/chirongoroundtc/ChironGoRoundTC%5Bwght%5D.ttf"; }
cat index.html src/*.js src/*.css > .cache/chars.txt
printf 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,:;!?%%+-/()[]×·—…，。、！？：；「」『』（）％～' >> .cache/chars.txt
.venv-blender/bin/pyftsubset "$SRC" --text-file=.cache/chars.txt --flavor=woff2 --layout-features='kern,palt,tnum,halt' --output-file=public/assets/font.woff2
ls -la public/assets/font.woff2
