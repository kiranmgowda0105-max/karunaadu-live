#!/bin/sh
# Builds all vehicles at the same time, then packs them. Run: sh tools/blender/vehicles.sh
cd "$(dirname "$0")" || exit 1
BLENDER="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
for v in auto scooter "bike cycle" car van bus; do "$BLENDER" -b --factory-startup -P vehicles.py -- $v 2>&1 | grep -E "VEHICLE|Error|rror:|File .*(forge|vehicles)" & done
wait
node pack-vehicles.mjs
