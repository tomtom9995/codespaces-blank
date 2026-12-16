#!/usr/bin/env python3
"""Validate tracking events produced by the Swift code against the JSON schema.

Usage: python3 scripts/validate_events.py <events.json>
Skips (exit 0) when the `jsonschema` package is not installed.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

try:
    import jsonschema
except ImportError:
    print("validate_events: jsonschema not installed, skipped")
    sys.exit(0)

schema = json.loads((ROOT / "docs" / "tracking-events.schema.json").read_text())
events = json.loads(Path(sys.argv[1]).read_text())
validator = jsonschema.Draft202012Validator(schema, format_checker=jsonschema.FormatChecker())
errors = [(e["name"], err.message) for e in events for err in validator.iter_errors(e)]
for name, message in errors:
    print(f"{name}: {message}")
print(f"validate_events: {len(events)} events, {len(errors)} errors")
sys.exit(1 if errors or not events else 0)
