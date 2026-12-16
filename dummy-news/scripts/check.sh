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

# Validate real events against docs/tracking-events.schema.json.
EVENTS="$(mktemp)"
(cd App/DummyNewsCore && DUMMY_NEWS_DUMP_EVENTS="$EVENTS" "$SWIFT" test -q --filter TrackingSchemaTests.testDumpEventsForExternalValidation >/dev/null)
python3 -I scripts/validate_events.py "$EVENTS"
rm -f "$EVENTS"

# Validate MockBackend/openapi.yaml against its examples and real SDK traffic.
WIRE="$(mktemp)"
(cd SDK && PSDK_DUMP_WIRE="$WIRE" "$SWIFT" test -q --filter WireDumpTests >/dev/null)
python3 -I scripts/validate_openapi.py "$WIRE"
rm -f "$WIRE"
