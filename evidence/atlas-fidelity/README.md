# Facility exterior review

These sheets show the 35 isolated facility models exported from the viewer's `createFacility` factory. Each image uses the same viewing direction and fits its building independently. Compare silhouettes, roof openings, entrances and loading areas against the corresponding CF-numbered artwork. Sizes across the sheets do not represent relative building scale.

## CF-01 through CF-12

Check the observation ring on CF-01, the stepped glazing on CF-08, the flared control room on CF-09 and the open sightline between the upper galleries at CF-12.

![CF-01 through CF-12](atlas-1.jpg)

## CF-13 through CF-24

Look for the covered public approaches at CF-16 and CF-24 and the pair of radomes above CF-20. CF-17 shows the five distant prototype homes. The viewer loads higher-detail models on approach.

![CF-13 through CF-24](atlas-13.jpg)

## CF-25 through CF-35

Check the planted terrace at CF-25, vehicle alignment on the loading aprons at CF-26, CF-27 and CF-29, the descending cascade at CF-28 and the paired solar arrays framing the glazed roof at CF-32.

![CF-25 through CF-35](atlas-25.jpg)

## Reproduce the review

From the repository root, with Blender 5.3.1 and ImageMagick on the path, run the following in Bash.

```bash
export CAMPUS_FACILITY_GLB_DIR=/tmp/atlas-glbs
export CAMPUS_FACILITY_REVIEW_OUTPUT=/tmp/atlas-jpgs
node scripts/export_facility_review.mjs
CAMPUS_FACILITY_WIDTH=440 CAMPUS_FACILITY_SAMPLES=3 \
  blender -b -t 2 --factory-startup -P scripts/render_facility_review.py
node scripts/audit-coplanar.mjs
node --test tests/atlas-arrivals.test.js
(
  cd "$CAMPUS_FACILITY_REVIEW_OUTPUT" || exit 1
  for start in 1 13 25; do
    files=()
    for ((i=start; i<start+12 && i<=35; i++)); do
      files+=("$(printf 'CF-%02d.jpg' "$i")")
    done
    montage -font DejaVu-Sans -pointsize 16 -fill '#e8bc6e' -label '%t' \
      "${files[@]}" -tile 4x3 -geometry 378x284+5+6 -background '#090f1e' \
      -quality 94 "atlas-$start.jpg"
  done
)
```

The coplanar audit found zero flagged face overlaps across the 35 facilities at its default thresholds. The arrival tests also check clearances, sightlines, slab heights and roof equipment placement. These low-sample Cycles renders use neutral lighting and intact exteriors. They cannot establish WebGL appearance, device performance, exact agreement with cutaway illustrations, hidden geometry or surveyed dimensions. The CF-24 and CF-25 area caveats still apply.
