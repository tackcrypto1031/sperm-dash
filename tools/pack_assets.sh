#!/bin/sh
# 合併零件 → models.glb（meshopt + webp 貼圖）、圖示轉 webp、合併成一個可編輯的 models.blend
set -e
cd "$(dirname "$0")/.."
.venv-blender/bin/python tools/pack_icons.py &
.venv-blender/bin/python tools/pack_blend.py >/dev/null 2>&1 &
npx gltf-transform merge .cache/parts/*.glb .cache/merged.glb --merge-scenes
npx gltf-transform optimize .cache/merged.glb public/assets/models.glb --compress meshopt --texture-compress webp --texture-size 1024 --flatten false --join false --instance false --simplify false --palette false
wait
