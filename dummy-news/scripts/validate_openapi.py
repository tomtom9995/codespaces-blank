#!/usr/bin/env python3
"""Validate MockBackend/openapi.yaml: its examples and real SDK wire traffic must match its schemas.

Usage: python3 scripts/validate_openapi.py [wire-dump.json]
Skips (exit 0) when PyYAML or jsonschema is missing.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

try:
    import jsonschema
    import yaml
except ImportError:
    print("validate_openapi: PyYAML/jsonschema not installed, skipped")
    sys.exit(0)

spec = yaml.safe_load((ROOT / "MockBackend" / "openapi.yaml").read_text())
schemas = spec["components"]["schemas"]
errors = []


def validator_for(schema_name):
    # Resolve #/components/... references against the whole spec.
    wrapped = {"$schema": "https://json-schema.org/draft/2020-12/schema", **spec, "$ref": f"#/components/schemas/{schema_name}"}
    return jsonschema.Draft202012Validator(wrapped, format_checker=jsonschema.FormatChecker())


def check(label, schema_name, instance):
    for err in validator_for(schema_name).iter_errors(instance):
        errors.append(f"{label}: {'/'.join(map(str, err.absolute_path))}: {err.message}")


# 1. Examples in the spec.
examples = 0
for path, item in spec["paths"].items():
    for method, op in item.items():
        body = op.get("requestBody", {}).get("content", {}).get("application/json", {})
        if "example" in body:
            check(f"{method.upper()} {path} request example", body["schema"]["$ref"].split("/")[-1], body["example"])
            examples += 1
        for status, response in op.get("responses", {}).items():
            content = response.get("content", {}).get("application/json", {})
            ref = content.get("schema", {}).get("$ref")
            if "example" in content and ref:
                check(f"{method.upper()} {path} {status} example", ref.split("/")[-1], content["example"])
                examples += 1

# 2. Real traffic dumped by the SDK tests.
traffic = 0
if len(sys.argv) > 1:
    dump = json.loads(Path(sys.argv[1]).read_text())
    for schema_name, instance in dump.items():
        if instance is None:
            errors.append(f"wire {schema_name}: missing in dump")
            continue
        check(f"wire {schema_name}", schema_name, instance)
        traffic += 1
    types = {e["type"] for e in (dump.get("EventsBatch") or {}).get("events", [])}
    expected = set(schemas["Signal"]["properties"]["type"]["enum"])
    if types != expected:
        errors.append(f"wire EventsBatch: signal types {sorted(types)} != spec {sorted(expected)}")

for line in errors:
    print(line)
print(f"validate_openapi: {examples} examples, {traffic} wire bodies, {len(errors)} errors")
sys.exit(1 if errors else 0)
