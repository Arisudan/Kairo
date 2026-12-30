#!/bin/sh
# Draws every layer of the start screen (public/entry). About 40 minutes on 8 threads; Blender 4.2 LTS, no GPU needed.
#
#   sh blender/environment/start_screen/render.sh WORK_DIR
#
# WORK_DIR must hold:
#   world.glb              the running game's scene, saved with three's GLTFExporter from a build with static
#                          batching off, once every district and the airport have finished building
#   male.glb, female.glb   the Explorer models from public/models/characters
set -e
here=$(cd "$(dirname "$0")" && pwd); work=$(cd "$1" && pwd); out="$here/../../../public/entry"
look="AgX - High Contrast"; ex='"border":[0.07,0.27,0.08,0.88],"mode":"ex","noise":0.03'
draw() { script=$1; shift; blender -b --factory-startup -P "$here/$script" -- "$work" "$@"; }
mkdir -p "$work/exr"
node "$here/sky.mjs" "$work/sky.png" 8192 14 62 5.6
draw import_world.py
draw bay.py "$(cat "$here/bay.json")"
draw develop_bay.py plate "$work/plate.png" 0.25 "$look"
draw ledge.py '{"mode":"fg","tag":"fg","spp":32,"noise":0.035,"size":[2560,1440]}'
draw ledge.py '{"mode":"drone","tag":"drone","spp":48,"noise":0.03,"size":[2560,1440],"border":[0.20,0.35,0.74,0.88]}'
for who in "ex male 1.80" "exf female 1.72"; do
  set -- $who
  draw ledge.py "{$ex,\"tag\":\"$1\",\"who\":\"$2\",\"tall\":$3,\"spp\":64,\"size\":[2560,1440]}"
  draw ledge.py "{$ex,\"tag\":\"$1\",\"who\":\"$2\",\"tall\":$3,\"spp\":22,\"size\":[1920,1080],\"loop\":24}"
  draw develop_layers.py 0.25 "$look" $1 $(for i in $(seq -w 0 23); do echo $1-$i; done)
done
draw develop_layers.py 0.25 "$look" fg drone
python3 "$here/pack.py" "$work" "$out"
