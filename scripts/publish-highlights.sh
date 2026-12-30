#!/usr/bin/env bash
# One pass: reads the published list, adds the latest videos, publishes it if anything changed.
set -euo pipefail
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
code=0; git ls-remote --exit-code --heads origin highlights > /dev/null || code=$?
if [ "$code" = 2 ]; then echo '{}' > "$tmp/old.json" # first run: the branch does not exist yet
elif [ "$code" = 0 ]; then git fetch -q origin highlights; git show FETCH_HEAD:highlights.json > "$tmp/old.json"
else exit "$code"; fi
node scripts/update-highlights.mjs "$tmp/old.json" "$tmp/new.json"
if cmp -s "$tmp/old.json" "$tmp/new.json"; then echo 'No change'; exit 0; fi
blob=$(git hash-object -w "$tmp/new.json")
tree=$(printf '100644 blob %s\thighlights.json\n' "$blob" | git mktree)
commit=$(git commit-tree "$tree" -m 'Update highlights')
git push -q --force origin "$commit:refs/heads/highlights"
echo 'Published'
