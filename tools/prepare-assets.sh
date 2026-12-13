#!/bin/bash
# Optional, offline asset build. The site serves the results directly.
# Usage: PATH=/path/to/ktx/bin:$PATH tools/prepare-assets.sh /path/to/polyhaven
# Input names: <slug>_{Diffuse,nor_gl,Rough}.jpg and <slug>_hdri.hdr.
set -eu
input=${1:?Provide the directory of Poly Haven originals}
output="$(dirname "$0")/../assets"
tmp=$(mktemp -d)
trap 'rm -f "$tmp/detail.png"; rmdir "$tmp"' EXIT
mkdir -p "$output"/{512,1024,2048,sky}

compress() {
  # Compressed textures are uploaded directly, so flip once here rather than in WebGL.
  toktx --genmipmap --lower_left_maps_to_s0t0 --threads 4 --assign_primaries bt709 "$@"
}

for id in brick_wall_006 brick_wall_09 factory_brick brick_wall_001 clay_roof_tiles roof_slates_02 cobblestone_floor_05 gravel_road grass_ground weathered_brown_planks grey_plaster_02; do
  echo "$id"
  for size in 512 1024 2048; do
    compress --resize "${size}x${size}" --assign_oetf srgb --encode etc1s --qlevel 195 \
      "$output/$size/$id.ktx2" "$input/${id}_Diffuse.jpg"
  done
  for size in 512 1024; do
    # Store tangent-space normal X/Y and linear roughness together. Z is positive.
    oiiotool "$input/${id}_nor_gl.jpg" --resize "${size}x${size}" --ch R,G \
      "$input/${id}_Rough.jpg" --resize "${size}x${size}" --ch 0 \
      --chappend --chnames R,G,B -d uint8 -o "$tmp/detail.png"
    compress --assign_oetf linear --encode uastc --uastc_quality 2 --uastc_rdo_l 2.5 --zcmp 15 \
      "$output/$size/$id-detail.ktx2" "$tmp/detail.png"
  done
done

for id in kloofendal_38d_partly_cloudy_puresky qwantani_sunset_puresky belfast_sunset_puresky; do
  oiiotool "$input/${id}_hdri.hdr" --resize:filter=box 1024x512 --minc 36 -o "$output/sky/$id.hdr"
done
