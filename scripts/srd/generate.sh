#!/usr/bin/env bash
# Regenerates the SRD reference data in packages/rules/src/srd/ from a local copy of the Mausritter SRD 2.3
# Markdown (CC BY 4.0). The copy is not committed. Needs python3 (standard library only).
#
# Usage: scripts/srd/generate.sh [path/to/mausritter-srd-2.3.md]
# Default path: mausritter-srd-2.3.md in the root of the main checkout (works from git worktrees too).
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
main_root="$(cd "$(git -C "$repo" rev-parse --path-format=absolute --git-common-dir)/.." && pwd)"
srd="${1:-$main_root/mausritter-srd-2.3.md}"
out="$repo/packages/rules/src/srd"

# emit.py finds tables by their line numbers in SRD 2.3, so a different file would silently read the wrong rows.
expected="7320c68488e194ea7139797d3c55d0cc66d4b82252bec99fa47526e546a72c75"
actual="$(shasum -a 256 "$srd" | cut -d' ' -f1)"
if [[ "$actual" != "$expected" ]]; then
  echo "This is not the SRD 2.3 file the generators were written for (sha256 $actual)." >&2
  echo "Update the line numbers in emit.py and the section list in reference.py, then the checksum here." >&2
  exit 1
fi

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
python3 -I "$here/extract.py" "$srd" "$tmp/tables.json" > /dev/null
python3 -I "$here/emit.py" "$tmp/tables.json" "$out" > /dev/null
python3 -I "$here/reference.py" "$srd" "$out/reference.ts"
python3 -I "$here/creatures.py" "$srd" "$out/creatures.ts" > /dev/null
python3 -I "$here/factions.py" "$srd" "$out/factions.ts" > /dev/null
(cd "$repo" && pnpm exec prettier --write "packages/rules/src/srd/*.ts" > /dev/null)
echo "Regenerated $out. Review the diff, then run: pnpm test"
