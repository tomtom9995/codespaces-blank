#!/usr/bin/env bash
# Run all checks that work without Xcode. Use before every commit.
set -euo pipefail
cd "$(dirname "$0")/.."
SWIFT="${SWIFT:-$(command -v swift || echo /opt/swift/usr/bin/swift)}"
python3 -I scripts/check_pbxproj.py
for pkg in SDK App/DummyNewsCore; do
  echo "== $pkg"
  (cd "$pkg" && "$SWIFT" build -q && "$SWIFT" test -q 2>&1 | grep -E "Executed .* tests|error" | tail -1)
done
